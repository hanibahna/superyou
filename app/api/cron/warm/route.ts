import { NextResponse, type NextRequest } from "next/server";

// Every 5 minutes: keeps a server ready (catalogue already loaded) and the pages visitors land on most in the
// CDN cache (home, categories, brand pages, best sellers), so they open fast instead of being built on request.
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  const started = Date.now();
  const [{ siteUrl }, { liveCards }, { getTaxonomy }, { brandHref }] = await Promise.all([import("@/lib/site-url"), import("@/lib/listing"), import("@/lib/catalog"), import("@/lib/brand-pages")]);
  const [cards, tax] = await Promise.all([liveCards(), getTaxonomy()]);
  const live = cards.filter((c) => c.inStock);
  const brandCount = new Map<string, number>();
  for (const c of live) brandCount.set(c.brand, (brandCount.get(c.brand) ?? 0) + 1);
  const topBrands = [...brandCount].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([b]) => brandHref(b));
  const topProducts = live
    .sort((a, b) => Number(b.tags.includes("favorite")) - Number(a.tags.includes("favorite")) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0) || (b.compareAt ?? 0) - (a.compareAt ?? 0))
    .slice(0, 60).map((c) => `/products/${c.slug}/`);
  const cats = tax.categories.filter((c) => c.menu !== false && live.some((p) => p.category === c.slug)).map((c) => `/shop/${c.slug}/`);
  const paths = ["/", "/brands/", "/shop/?sale=1", "/christmas/", ...cats, ...topBrands, ...topProducts];
  const base = siteUrl();
  let ok = 0, slow = 0;
  // A few at a time, so the warm-up never competes with real visitors.
  for (let i = 0; i < paths.length; i += 6) {
    const batch = paths.slice(i, i + 6);
    const res = await Promise.all(batch.map(async (p) => {
      const s = Date.now();
      const r = await fetch(base + p, { headers: { "user-agent": "SuperYouWarmup/1.0" }, cache: "no-store" }).catch(() => null);
      await r?.arrayBuffer().catch(() => null);
      return { ok: !!r?.ok, ms: Date.now() - s };
    }));
    ok += res.filter((x) => x.ok).length;
    slow += res.filter((x) => x.ms > 1500).length;
    if (Date.now() - started > 100_000) break;
  }
  const out = { pages: paths.length, ok, slow, ms: Date.now() - started };
  console.log("warm cron", JSON.stringify(out));
  return NextResponse.json(out);
}
