import { NextResponse, type NextRequest } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { liveProducts } from "@/lib/pricing";
import { getTaxonomy } from "@/lib/catalog";
import { searchProducts } from "@/lib/search";

// Ad maker: products with their LIVE shop price (the same one an ad must show), best sellers first.
export async function GET(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  const live = await liveProducts();
  let list = live.list.filter((p) => p.inStock && p.image);
  if (q) list = searchProducts(list, q, await getTaxonomy()).slice(0, 24);
  else list = list.filter((p) => p.tags.includes("favorite")).sort((a, b) => (b.reviewCount ?? 0) - (a.reviewCount ?? 0) || b.price - a.price).slice(0, 48);
  const seen = new Set<string>();
  const out = list.filter((p) => (seen.has(p.slug) ? false : (seen.add(p.slug), true))).map((p) => ({
    slug: p.slug, brand: p.brand, name: p.name, variant: p.variant ?? "", category: p.category,
    price: p.price, was: p.compareAt && p.compareAt > p.price ? p.compareAt : null, image: p.image,
  }));
  return NextResponse.json({ products: out });
}
