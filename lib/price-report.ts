import "server-only";

// Internal price comparison report (emailed to the owners, never shown to customers, so the
// shops we buy from, NeoVitale included, are named here). Built from the competitor price
// database that every price check keeps (lib/price-match.ts): only prices seen in the last 2 days.
import { db } from "@/lib/db";
import { getGrowth } from "@/lib/growth-store";
import { liveProducts } from "@/lib/pricing";
import { getMargins, floorPrice } from "@/lib/margins";
import { REPORT_TO } from "@/lib/neo-sync";
import { sendEmail } from "@/lib/email";
import { alwaysOnSale, type Rec } from "@/lib/price-match";

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const row = (a: unknown[]) => a.map(csvCell).join(",");
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Competitor prices seen in the last `days` days: productId → shop label → record. */
async function scanPrices(days = 2) {
  const sites = (await getGrowth()).priceMatch.sites.filter((s) => s.enabled);
  const fresh = Date.now() - days * 86400_000;
  // productId → { shop label → Rec }
  const at = new Map<string, Map<string, Rec>>();
  for (const s of sites) {
    let cursor = "0";
    do {
      const [next, flat] = (await db.cmd<[string, string[]]>(["HSCAN", `pm:db:${s.domain}`, cursor, "COUNT", 3000])) ?? ["0", []];
      for (let i = 0; i < flat.length; i += 2) {
        try {
          const r = JSON.parse(flat[i + 1]) as Rec;
          if (Date.parse(r.seen) < fresh) continue;
          (at.get(flat[i]) ?? at.set(flat[i], new Map()).get(flat[i])!).set(s.label, r);
        } catch { /* skip */ }
      }
      cursor = String(next);
    } while (cursor !== "0");
  }
  // Copies of the same product from several catalogs share what any copy was matched to.
  for (const ids of await (await import("@/lib/pricing")).duplicateIdGroups().catch(() => [] as string[][])) {
    const merged = new Map<string, Rec>();
    for (const id of ids) for (const [shop, r] of at.get(id) ?? []) { const o = merged.get(shop); if (!o || r.p < o.p) merged.set(shop, r); }
    if (merged.size) for (const id of ids) at.set(id, new Map(merged));
  }
  return { sites, at };
}

export async function buildComparison() {
  const { sites, at } = await scanPrices();
  const live = await liveProducts();
  const margins = await getMargins();
  const neo = sites.find((s) => /neovitale/i.test(s.domain))?.label ?? "NeoVitale";
  const labels = sites.map((s) => s.label);
  const head = ["Product ID", "Brand", "Product", "Size / shade", "Category", "Our price now", "Our regular price", "On sale", "Our cost", "Our margin %", "Lowest we can go (min. margin)", "SuperPrice / claim", `${neo} price`, "Cheapest other shop", "Its price", "Ours vs cheapest %", "Shops that have it", ...labels];
  const lines = [row(head)];
  const per = new Map<string, { n: number; cheaper: number; same: number; dearer: number; ratios: number[] }>();
  let withData = 0, weCheapest = 0, cheaperElsewhere = 0;
  for (const p of live.list) {
    const shops = at.get(p.id);
    if (!shops?.size) continue;
    withData++;
    const x = p as typeof p & { matchWas?: number; cmpVs?: number; pmLose?: boolean };
    const regular = x.matchWas ?? (p.compareAt && p.compareAt > p.price ? p.compareAt : p.price);
    const others = [...shops].filter(([l]) => l !== neo).sort((a, b) => a[1].p - b[1].p);
    const best = others[0];
    if (best && best[1].p < p.price - 0.005) cheaperElsewhere++; else weCheapest++;
    for (const [l, r] of shops) {
      const s = per.get(l) ?? per.set(l, { n: 0, cheaper: 0, same: 0, dearer: 0, ratios: [] }).get(l)!;
      s.n++;
      s.ratios.push(r.p / p.price);
      if (r.p < p.price * 0.995) s.cheaper++; else if (r.p > p.price * 1.005) s.dearer++; else s.same++;
    }
    const floor = floorPrice(p, margins);
    lines.push(row([
      p.id, p.brand, p.name, p.variant ?? p.size ?? "", p.category, r2(p.price), r2(regular), p.price < regular - 0.005 ? "yes" : "",
      p.cost ? r2(p.cost) : "", p.cost ? Math.round(((p.price - p.cost) / p.price) * 1000) / 10 : "", floor !== undefined ? r2(floor) : "",
      x.matchWas ? "SuperPrice" : x.cmpVs ? "Lowest listed" : x.pmLose ? "Hidden (cheaper elsewhere)" : "",
      shops.get(neo)?.p ?? "", best?.[0] ?? "", best ? r2(best[1].p) : "", best ? Math.round(((p.price - best[1].p) / best[1].p) * 1000) / 10 : "", shops.size,
      ...labels.map((l) => (shops.get(l) ? r2(shops.get(l)!.p) : "")),
    ]));
  }
  const shopLines = [row(["Shop", "Products in common", "Cheaper than us", "Same price", "Dearer than us", "Median their price ÷ ours", "Typical gap"])];
  for (const l of labels) {
    const s = per.get(l);
    if (!s) { shopLines.push(row([l, 0, "", "", "", "", "not read or nothing in common"])); continue; }
    const m = s.ratios.sort((a, b) => a - b)[Math.floor(s.ratios.length / 2)];
    shopLines.push(row([l, s.n, s.cheaper, s.same, s.dearer, Math.round(m * 1000) / 1000, m < 1 ? `${Math.round((1 - m) * 100)}% cheaper` : `${Math.round((m - 1) * 100)}% dearer`]));
  }
  return { products: lines.join("\n"), shops: shopLines.join("\n"), summary: { visible: live.list.length, withData, weCheapest, cheaperElsewhere, shops: sites.length } };
}

export async function emailComparison() {
  const r = await buildComparison();
  const day = new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Beirut" }).replace(/\//g, "-");
  const s = r.summary;
  const text = `SuperYou price comparison, ${day}

Products on sale on the site: ${s.visible.toLocaleString()}
Found at one or more shops (incl. NeoVitale): ${s.withData.toLocaleString()}
  We are the cheapest (or same price): ${s.weCheapest.toLocaleString()}
  At least one shop is cheaper (excl. NeoVitale): ${s.cheaperElsewhere.toLocaleString()}
Shops compared: ${s.shops}

Attached:
- price-comparison-products: one row per product, our price, cost, margin, the lowest we can go, NeoVitale's price, the cheapest other shop, and a column per shop.
- price-comparison-shops: per shop, products in common and how often they are cheaper or dearer.

Prices are the shelf prices each shop lists (their promo codes and delivery fees not included), from price checks of the last 2 days.`;
  const att = [
    { filename: `price-comparison-products-${day}.csv`, content: Buffer.from("﻿" + r.products, "utf8").toString("base64") },
    { filename: `price-comparison-shops-${day}.csv`, content: Buffer.from("﻿" + r.shops, "utf8").toString("base64") },
  ];
  const sent: boolean[] = [];
  for (const to of REPORT_TO) sent.push(await sendEmail(to, `SuperYou price comparison ${day}`, text, att).catch(() => false));
  return { sent, summary: s, bytes: r.products.length };
}


export type ShopPrice = { shop: string; price: number; was?: number; alwaysSale?: boolean; url: string; how: Rec["how"]; seen: string; first: string; history: [string, number][] };
export type ProductComparison = {
  id: string; slug: string; brand: string; name: string; size: string; category: string; image?: string;
  price: number; regular: number; cost?: number; marginPct?: number; floor?: number; status: string;
  supplier?: number; best?: { shop: string; price: number }; gapPct?: number; position: "cheapest" | "same" | "dearer" | "only-us";
  shops: ShopPrice[];
};

/** Admin price analysis: every product we sell, with each listed shop's price (internal only). */
export async function comparisonData(days = 2) {
  const { sites, at } = await scanPrices(days);
  const live = await liveProducts();
  const margins = await getMargins();
  const neo = sites.find((s) => /neovitale/i.test(s.domain))?.label ?? "NeoVitale";
  const report = (await (await import("@/lib/price-match")).getReport().catch(() => ({ report: null }))).report;
  const products: ProductComparison[] = [];
  for (const p of live.list) {
    const shops = at.get(p.id);
    const x = p as typeof p & { matchWas?: number; cmpVs?: number; pmLose?: boolean; slug: string; image?: string };
    const regular = x.matchWas ?? (p.compareAt && p.compareAt > p.price ? p.compareAt : p.price);
    const list: ShopPrice[] = [...(shops ?? [])].map(([shop, r]) => ({ shop, price: r2(r.p), was: r.was, alwaysSale: alwaysOnSale(r) || undefined, url: r.u, how: r.how, seen: r.seen, first: r.first, history: (r.h ?? []).slice(-30) })).sort((a, b) => a.price - b.price);
    const others = list.filter((s) => s.shop !== neo);
    const best = others[0];
    const gap = best ? Math.round(((p.price - best.price) / best.price) * 1000) / 10 : undefined;
    const position: ProductComparison["position"] = !best ? "only-us" : best.price < p.price - 0.005 ? "dearer" : Math.abs(best.price - p.price) <= 0.005 ? "same" : "cheapest";
    const floor = floorPrice(p, margins);
    products.push({
      id: p.id, slug: x.slug, brand: p.brand, name: p.name, size: (p.variant ?? p.size ?? "") as string, category: p.category, image: x.image,
      price: r2(p.price), regular: r2(regular), cost: p.cost ? r2(p.cost) : undefined, marginPct: p.cost ? Math.round(((p.price - p.cost) / p.price) * 1000) / 10 : undefined,
      floor: floor !== undefined ? r2(floor) : undefined,
      status: x.matchWas ? "SuperPrice" : x.cmpVs ? "Lowest listed" : x.pmLose ? "Hidden (cheaper elsewhere)" : "",
      supplier: list.find((s) => s.shop === neo)?.price, best: best ? { shop: best.shop, price: best.price } : undefined, gapPct: gap, position, shops: list,
    });
  }
  const shopStats = sites.map((s) => {
    let n = 0, cheaper = 0, same = 0, dearer = 0; const ratios: number[] = [];
    for (const p of products) { const sp = p.shops.find((x) => x.shop === s.label); if (!sp) continue; n++; ratios.push(sp.price / p.price); if (sp.price < p.price * 0.995) cheaper++; else if (sp.price > p.price * 1.005) dearer++; else same++; }
    ratios.sort((a, b) => a - b);
    const rep = report?.sites.find((x) => x.domain === s.domain);
    return { shop: s.label, domain: s.domain, codePct: s.codePct ?? 0, supplier: s.label === neo, n, cheaper, same, dearer, median: ratios.length ? Math.round(ratios[Math.floor(ratios.length / 2)] * 1000) / 1000 : null,
      read: rep ? { products: rep.products, matched: rep.matched, byBarcode: rep.byBarcode, error: rep.error } : null };
  });
  return { products, shopStats, neo, days, at: new Date().toISOString(), lastCheck: report?.at ?? null };
}
