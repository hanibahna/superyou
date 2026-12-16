import { codeShops } from "@/lib/shop-codes";
import { NextResponse, type NextRequest } from "next/server";
import { queryShop } from "@/lib/listing";
import { parseQuery } from "@/lib/shop-query";
import { siteUrl } from "@/lib/site-url";
import { listingTips } from "@/lib/tips";

// Native app: search and browse (same filters as /shop: q, category, collection, brand, concern, origin, sale, sort, page,
// plus the sports filters stype, flavour, form, diet on sports-nutrition collections).
export async function GET(req: NextRequest) {
  const sp = Object.fromEntries([...req.nextUrl.searchParams.keys()].map((k) => [k, req.nextUrl.searchParams.getAll(k)]));
  const q = parseQuery(sp);
  const r = await queryShop({ ...q, perPage: 24 });
  const abs = (u?: string) => (!u ? "" : u.startsWith("http") ? u : `${siteUrl()}${u}`);
  // Filters for the app's filter sheet (first page only, so scrolling stays light).
  const facets = r.page === 1 ? { brands: r.facets.brands.slice(0, 60), concerns: r.facets.concerns.map((c) => ({ slug: c.slug, name: c.name, count: c.count })), categories: r.facets.categories.map((c) => ({ slug: c.slug, name: c.name, count: c.count })), price: r.priceRange, sports: (r.facets.sports ?? []).map((g) => ({ key: g.key, title: g.title, options: g.options.filter((o) => o.count > 0).map((o) => ({ slug: o.slug, name: o.label, count: o.count })) })).filter((g) => g.options.length) } : null;
  // Tips at the top of the list, like the website's listing pages (matched to the search, category, collection or brand).
  const tips = r.page === 1 ? listingTips(r.items, [q.q, q.category, q.collection?.replace(/[-/]/g, " "), ...(q.brand ?? [])]).slice(0, 6) : [];
  // Same answer for every shopper: the CDN keeps it a minute and serves the last copy instantly while it refreshes.
  return NextResponse.json({ items: r.items.map((p) => codeShops({ ...p, image: abs(p.image) })), total: r.total, page: r.page, pages: r.pages, facets, tips }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=3600" } });
}
