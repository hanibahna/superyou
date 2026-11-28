import { NextResponse, type NextRequest } from "next/server";
import { adminGuard, currentAdmin } from "@/lib/admin-auth";
import { audit } from "@/lib/admin-session";
import { getMargins, saveMargins } from "@/lib/margins";
import { getIndex, getProductsDetailed, saveProducts } from "@/lib/catalog";
import { discountFor, normBrand } from "@/lib/costs/neovitale";

export const maxDuration = 300;

// Brands with no NeoVitale rate get an estimated one: the median rate of priced brands in the same
// main category (skin care, make up, hair, baby…). Cost = NeoVitale's regular price (not a sale price)
// × (1 − rate). POST {apply:false} = preview, {apply:true} = save and recompute costs.
export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { apply } = ((await req.json().catch(() => ({}))) ?? {}) as { apply?: boolean };
  const [m, idx] = await Promise.all([getMargins(), getIndex()]);
  const neo = idx.all.filter((p) => p.source === "neovitale.com" && p.status === "active" && p.price > 0);
  const byBrand = new Map<string, { cats: Map<string, number>; n: number }>();
  for (const p of neo) {
    const b = byBrand.get(p.brand) ?? byBrand.set(p.brand, { cats: new Map(), n: 0 }).get(p.brand)!;
    const c = p.feedCategory ?? p.category;
    b.cats.set(c, (b.cats.get(c) ?? 0) + 1); b.n++;
  }
  const mainCat = (b: string) => [...byBrand.get(b)!.cats].sort((x, y) => y[1] - x[1])[0][0];
  const known = new Map<string, number[]>(), all: number[] = [];
  const missing: string[] = [];
  for (const b of byBrand.keys()) {
    const r = discountFor(b, "");
    if (typeof r === "number") { (known.get(mainCat(b)) ?? known.set(mainCat(b), []).get(mainCat(b))!).push(r); all.push(r); }
    else if (r === undefined) missing.push(b);
  }
  const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  // Rounded down to a whole 5% so an estimate never claims a cheaper cost than similar brands typically get.
  const catRate = new Map([...known].map(([c, a]) => [c, Math.floor(median(a) / 5) * 5]));
  // Categories with fewer than 3 priced brands (supplements, oral care, health…) take the cautious
  // lower quartile of all rates: a smaller assumed discount means a higher assumed cost.
  const q1 = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 4)] : 0; };
  const fallback = Math.floor(q1(all) / 5) * 5;
  const est = missing.map((b) => ({ brand: b, category: mainCat(b), products: byBrand.get(b)!.n, rate: known.get(mainCat(b))?.length && known.get(mainCat(b))!.length >= 3 ? catRate.get(mainCat(b))! : fallback }));
  const summary = { brands: est.length, products: est.reduce((s, e) => s + e.products, 0), byCategory: Object.fromEntries([...new Set(est.map((e) => e.category))].map((c) => [c, { rate: est.find((e) => e.category === c)!.rate, brands: est.filter((e) => e.category === c).length, basedOn: known.get(c)?.length ?? 0 }])), fallback };
  if (!apply) return NextResponse.json({ ...summary, est });
  const next = { ...m, neoRates: { ...m.neoRates, ...Object.fromEntries(est.map((e) => [e.brand, e.rate])) }, estimated: [...new Set([...(m.estimated ?? []), ...est.map((e) => e.brand.toLowerCase())])] };
  await saveMargins(next);
  const changed = new Set(est.map((e) => normBrand(e.brand)));
  const ids = idx.all.filter((p) => p.source === "neovitale.com" && changed.has(normBrand(p.brand))).map((p) => p.id);
  let costsUpdated = 0;
  for (let i = 0; i < ids.length; i += 400) {
    const part = await getProductsDetailed(ids.slice(i, i + 400));
    await saveProducts(part.map((p) => { const r = discountFor(p.brand, p.name); costsUpdated++; return { ...p, cost: typeof r === "number" && p.price > 0 ? Math.round(p.price * (1 - r / 100) * 100) / 100 : undefined }; }));
  }
  const me = await currentAdmin();
  await audit(me?.name ?? "admin", `Margins: estimated NeoVitale rates for ${est.length} brands`).catch(() => {});
  return NextResponse.json({ ...summary, applied: true, costsUpdated, est });
}
