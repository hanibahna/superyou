import { MARKET } from "@/lib/market-mode";
import { babyGroup } from "@/lib/baby";
import { suppGroup } from "@/lib/supplements";
import { skinGroup } from "@/lib/skin";
import "server-only";

// Server-side catalog queries: grouping variants into cards, filtering, search, facets, paging.

import { forShopper, genderOf } from "@/lib/gender";
import { brandKey, getTaxonomy } from "@/lib/catalog";
import { discountPct, type ProductLite, type Tag, type Taxonomy } from "@/lib/data/catalog";
import { shopImg } from "@/lib/img-server";
import { liveProducts } from "@/lib/pricing";
import { searchProducts } from "@/lib/search";
import type { ProductSource, SearchSettings } from "@/lib/site";
import { getCollections, getSearchSettings } from "@/lib/site-store";

/** One card on a listing = one item, possibly with several sizes/shades. */
export type CardItem = ProductLite & { variantCount: number; priceMax: number; /** Marketplace copy: the offer shown (seller, days to arrive) and how many offers there are. */ seller?: string; mk?: { seller: string; sellerSlug: string; days: number; n: number; from: number } };

export function toCards(list: ProductLite[]): CardItem[] {
  const groups = new Map<string, ProductLite[]>();
  for (const p of list) {
    const g = groups.get(p.slug);
    g ? g.push(p) : groups.set(p.slug, [p]);
  }
  const out: CardItem[] = [];
  for (const vs of groups.values()) {
    const live = vs.filter((v) => v.inStock);
    const priced = vs.filter((v) => v.price > 0);
    const pool = live.length ? live : priced.length ? priced : vs;
    const rep = pool.reduce((a, b) => (b.price < a.price ? b : a), pool[0]);
    const { source: _src, cost: _cost, collections: _cols, ...card } = rep; // which supplier it came from never reaches the browser
    out.push({ ...card, image: shopImg(rep.image ?? vs.find((v) => v.image)?.image), inStock: live.length > 0, variantCount: vs.length, priceMax: Math.max(...vs.map((v) => v.price)) });
    // (a sold-out shade with no price yet never sets the "From" price: it isn't in the pool above)
  }
  return out;
}

export type ShopQuery = {
  q?: string;
  category?: string;
  /** A section inside a category (Baby & Mom → Nappy change…). */
  sub?: string;
  collection?: string;
  concern?: string[];
  brand?: string[];
  tag?: string;
  instock?: boolean;
  origin?: "local" | "international";
  for?: "men" | "women";
  sale?: boolean;
  bf?: boolean;
  min?: number;
  max?: number;
  sort?: "featured" | "price-asc" | "price-desc" | "discount" | "new";
  /** Sports Nutrition pages only: type, flavour, form and diet (see lib/sport-facets). */
  stype?: string[];
  flavour?: string[];
  form?: string[];
  diet?: string[];
  page?: number;
  perPage?: number;
  /** Marketplace copy: only one seller's products, and customer rating (4 = 4★ & up). */
  seller?: string;
  rating?: number;
  fast?: boolean;
};

export type ShopResult = {
  items: CardItem[];
  total: number;
  page: number;
  pages: number;
  facets: {
    categories: { slug: string; name: string; count: number }[];
    concerns: { slug: string; name: string; count: number }[];
    brands: { name: string; count: number }[];
    origins: { local: number; international: number };
    who?: { women: number; men: number };
    sports?: { key: string; title: string; options: { slug: string; label: string; count: number }[] }[];
    /** Marketplace copy: sellers with a count of matching products, and how many are rated 4★ and up. */
    sellers?: { slug: string; name: string; count: number }[];
    rated4?: number;
    fast?: number;
    sellerCount?: number;
  };
  taxonomy: Taxonomy;
  search: Pick<SearchSettings, "filters" | "popular">;
  priceRange: [number, number];
};

export async function queryShop(q: ShopQuery): Promise<ShopResult> {
  const [live, taxonomy, ss] = await Promise.all([liveProducts(), getTaxonomy(), getSearchSettings()]);
  let list = live.list;
  if (q.collection) list = await collectionMembers(q.collection, list);
  if (q.q) {
    list = searchProducts(list, q.q, taxonomy, ss);
    if (ss.outOfStock === "hide") {
      // Marketplace copy: a product another seller has in stock is in stock, even when SuperYou has none.
      const sellerStock = MARKET ? new Set([...(await (await import("@/lib/market")).allOffers())].filter(([, l]) => l.some((o) => o.stock > 0)).map(([id]) => id)) : null;
      list = list.filter((p) => p.inStock || !!sellerStock?.has(p.id));
    }
  }
  const prices = list.map((p) => p.price);
  const priceRange: [number, number] = prices.length ? [Math.floor(Math.min(...prices)), Math.ceil(Math.max(...prices))] : [0, 0];
  if (q.min !== undefined) list = list.filter((p) => p.price >= q.min!);
  if (q.max !== undefined) list = list.filter((p) => p.price <= q.max!);
  if (q.sale) list = list.filter((p) => (p.compareAt ?? 0) > p.price);
  if (q.bf) list = list.filter((p) => p.bf);

  // Facets are counted on the search result before the facet's own filter is applied,
  // so customers can see how many items each choice would give.
  const sub = q.category === "baby" ? babyGroup(q.sub) : q.category === "supplements" ? suppGroup(q.sub) : q.category === "skincare" ? skinGroup(q.sub) : undefined;
  const byCategory = q.category ? list.filter((p) => p.category === q.category && (!sub || sub.re.test(p.name))) : list;
  const byConcern = q.concern?.length ? byCategory.filter((p) => q.concern!.some((c) => p.concerns.includes(c))) : byCategory;
  const wantBrands = new Set((q.brand ?? []).map(brandKey));
  let filtered = wantBrands.size ? byConcern.filter((p) => wantBrands.has(brandKey(p.brand))) : byConcern;
  if (q.tag) filtered = filtered.filter((p) => p.tags.includes(q.tag as Tag));
  // Ships from Lebanon / imported: counted before this filter so both choices show their numbers.
  const slugsOf = (a: ProductLite[]) => new Set(a.map((p) => p.slug)).size;
  const origins = { local: slugsOf(filtered.filter((p) => p.origin !== "international")), international: slugsOf(filtered.filter((p) => p.origin === "international")) };
  if (q.origin) filtered = filtered.filter((p) => (q.origin === "international" ? p.origin === "international" : p.origin !== "international"));
  const who = { women: slugsOf(filtered.filter((p) => forShopper(p, "women"))), men: slugsOf(filtered.filter((p) => forShopper(p, "men"))) };
  if (q.for) filtered = filtered.filter((p) => forShopper(p, q.for!));
  // Sports Nutrition: Type, Flavour, Form and Diet. Each group is counted with the other groups' choices applied.
  let sports: ShopResult["facets"]["sports"];
  const { isSportsCollection, SPORT_FACETS, sportMatch } = await import("@/lib/sport-facets");
  if (isSportsCollection(q.collection)) {
    const want: Record<string, string[] | undefined> = { stype: q.stype, flavour: q.flavour, form: q.form, diet: q.diet };
    const passes = (p: ProductLite, skip?: string) => SPORT_FACETS.every((g) => g.key === skip || !want[g.key]?.length || want[g.key]!.some((o) => sportMatch(g.key, o, p)));
    sports = SPORT_FACETS.map((g) => {
      const pool = filtered.filter((p) => passes(p, g.key));
      return { key: g.key, title: g.title, options: g.opts.map((o) => ({ slug: o.slug, label: o.label, count: slugsOf(pool.filter((p) => sportMatch(g.key, o.slug, p))) })).filter((o) => o.count > 0 || want[g.key]?.includes(o.slug)) };
    }).filter((g) => g.options.length > 1 || (want[g.key]?.length ?? 0) > 0);
    filtered = filtered.filter((p) => passes(p));
  }

  // Marketplace copy: seller, customer-rating and delivery-speed filters (counted before their own filter).
  let market: { sellers: ShopResult["facets"]["sellers"]; rated4: number; fast: number } | undefined;
  let cards = toCards(filtered);
  if (MARKET) {
    const mk = await import("@/lib/market");
    const [offers, map, settings] = await Promise.all([mk.allOffers(), mk.sellers(), (await import("@/lib/site-store")).getSettings()]);
    const base = mk.baseDeliveryDays(settings.delivery.estimate);
    const active = [...map.values()].filter((s) => s.status === "active");
    const sellsIt = (p: ProductLite, sid: string) => (sid === mk.SELF ? p.inStock : !!offers.get(p.id)?.some((o) => o.sellerId === sid && o.stock > 0));
    const sellerFacet = [{ slug: mk.SELF_SELLER.slug, id: mk.SELF, name: "SuperYou" }, ...active.map((s) => ({ slug: s.slug, id: s.id, name: s.name }))];
    const wantSeller = q.seller ? sellerFacet.find((s) => s.slug === q.seller) : undefined;
    const rated4 = slugsOf(filtered.filter((p) => (p.rating ?? 0) >= 4 && (p.reviewCount ?? 0) > 0));
    const sellers = sellerFacet.map((s) => ({ slug: s.slug, name: s.name, count: slugsOf(filtered.filter((p) => sellsIt(p, s.id))) })).filter((s) => s.count > 0 || s.slug === q.seller);
    if (wantSeller) filtered = filtered.filter((p) => sellsIt(p, wantSeller.id));
    if (q.rating) filtered = filtered.filter((p) => (p.rating ?? 0) >= q.rating! && (p.reviewCount ?? 0) > 0);
    cards = await mk.applyBestOffers(toCards(filtered), base, q.seller);
    // "Arrives in 2 days or less": the offer shown can arrive within the shop's usual time.
    const fast = slugsOf(cards.filter((c) => (c as { mk?: { days: number } }).mk!.days <= Math.max(2, base)));
    if (q.fast) cards = cards.filter((c) => (c as { mk?: { days: number } }).mk!.days <= Math.max(2, base));
    market = { sellers, rated4, fast };
  }
  if (q.instock) cards = cards.filter((c) => c.inStock);

  const sort = q.sort ?? ss.defaultSort;
  const oosLast = !q.q || ss.outOfStock !== "show";
  if (sort === "price-asc") cards.sort((a, b) => a.price - b.price);
  else if (sort === "price-desc") cards.sort((a, b) => b.price - a.price);
  else if (sort === "discount") cards.sort((a, b) => (discountPct(b) ?? 0) - (discountPct(a) ?? 0));
  else if (sort === "new") cards.sort((a, b) => Number(b.tags.includes("new")) - Number(a.tags.includes("new")) || (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  else if (q.q) {
    // Keep search relevance order (cards come out in result order); optionally sink sold-out items.
    if (oosLast) cards.sort((a, b) => Number(b.inStock) - Number(a.inStock));
  } else { const { featured, soldUnits } = await import("@/lib/rank"); cards = featured(cards, await soldUnits()); }
  // Men's section: products made for men first, then unisex care (stable sort keeps the order above).
  if (q.for === "men" && !q.q && (!q.sort || q.sort === "featured")) cards.sort((a, b) => Number(genderOf(b) === "men") - Number(genderOf(a) === "men"));

  const perPage = q.perPage ?? ss.perPage;
  const pages = Math.max(1, Math.ceil(cards.length / perPage));
  const page = Math.min(Math.max(1, q.page ?? 1), pages);

  const countBy = <T,>(arr: ProductLite[], key: (p: ProductLite) => T[]) => {
    const m = new Map<T, Set<string>>();
    for (const p of arr) for (const k of key(p)) (m.get(k) ?? m.set(k, new Set()).get(k)!).add(p.slug);
    return m;
  };
  const catCounts = countBy(list, (p) => [p.category]);
  const conCounts = countBy(byCategory, (p) => p.concerns);
  const brandCounts = countBy(byConcern, (p) => [p.brand]);

  return {
    items: cards.slice((page - 1) * perPage, page * perPage),
    total: cards.length,
    page,
    pages,
    facets: {
      categories: taxonomy.categories.map((c) => ({ ...c, count: catCounts.get(c.slug)?.size ?? 0 })).filter((c) => (c.count > 0 && !["men", "women"].includes(c.slug)) || c.slug === q.category),
      concerns: taxonomy.concerns.map((c) => ({ slug: c.slug, name: c.name, count: conCounts.get(c.slug)?.size ?? 0 })).filter((c) => c.count > 0 || q.concern?.includes(c.slug)),
      brands: [...brandCounts.entries()].map(([name, s]) => ({ name, count: s.size })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      origins,
      // Women / Men were removed from the shop (28 Nov 2026): the "For" filter only shows while one is already chosen.
      who: q.for ? who : undefined,
      sports,
      ...(market ? { sellers: market.sellers, rated4: market.rated4, fast: market.fast, sellerCount: (market.sellers ?? []).filter((x) => x.count > 0).length } : {}),
    },
    taxonomy,
    search: { filters: ss.filters, popular: ss.popular },
    priceRange,
  };
}

/** Cards for a homepage section. */
export async function cardsByTag(tag: Tag, limit = 16): Promise<CardItem[]> {
  return cardsFor({ kind: "tag", value: tag }, limit, "discount");
}

export async function liveCards(): Promise<CardItem[]> {
  const live = await liveProducts();
  // Same list for everyone until the catalogue or prices change: build the cards once per version.
  return (await import("@/lib/memo")).memo(`cards:${live.key}`, 10 * 60_000, async () => toCards(live.list));
}

const listOf = (v: string) => v.split(/[,\n|]/).map((x) => x.trim()).filter(Boolean);

/** Cards for a configurable homepage product row. */
export async function cardsFor(src: ProductSource, limit = 16, sort: "featured" | "price-asc" | "discount" | "new" = "featured"): Promise<CardItem[]> {
  const { list } = await liveProducts();
  const vals = listOf(src.value);
  let pool: ProductLite[];
  switch (src.kind) {
    case "tag": pool = list.filter((p) => p.tags.includes(src.value as Tag)); break;
    case "category": pool = list.filter((p) => vals.includes(p.category)); break;
    case "brand": pool = list.filter((p) => vals.some((b) => b.toLowerCase() === p.brand.toLowerCase())); break;
    case "concern": pool = list.filter((p) => p.concerns.some((c) => vals.includes(c))); break;
    case "search": {
      const [tax, ss] = await Promise.all([getTaxonomy(), getSearchSettings()]);
      pool = searchProducts(list, src.value, tax, ss);
      break;
    }
    case "skus": {
      const order = vals.map((v) => v.toLowerCase());
      pool = list.filter((p) => order.includes(p.sku.toLowerCase()) || order.includes(p.slug)).sort((a, b) => order.indexOf(a.sku.toLowerCase()) - order.indexOf(b.sku.toLowerCase()));
      break;
    }
    case "newest": pool = [...list].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")); break;
    case "sale": pool = list.filter((p) => (p.compareAt ?? 0) > p.price); break;
    case "collection": pool = await collectionMembers(src.value.trim(), list); break;
  }
  let cards = toCards(pool).filter((c) => c.inStock);
  if (src.kind !== "skus" && src.kind !== "search" && src.kind !== "newest") {
    if (sort === "discount") cards.sort((a, b) => (discountPct(b) ?? 0) - (discountPct(a) ?? 0));
    else if (sort === "price-asc") cards.sort((a, b) => a.price - b.price);
    else if (sort === "new") cards.sort((a, b) => Number(b.tags.includes("new")) - Number(a.tags.includes("new")) || (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
    else cards.sort((a, b) => Number(b.tags.includes("favorite")) - Number(a.tags.includes("favorite")) || (discountPct(b) ?? 0) - (discountPct(a) ?? 0));
  }
  return cards.slice(0, limit);
}

/** Products in a collection: tagged members, plus brand and search rules set in Admin → Collections. */
export async function collectionMembers(key: string, list?: ProductLite[]): Promise<ProductLite[]> {
  const all = list ?? (await liveProducts()).list;
  const [cols, tax, ss] = await Promise.all([getCollections(), getTaxonomy(), getSearchSettings()]);
  const c = cols.items.find((x) => x.key.toLowerCase() === key.toLowerCase());
  const k = key.toLowerCase();
  const members = new Set(all.filter((p) => p.collections?.some((x) => x.toLowerCase() === k)).map((p) => p.id));
  if (c?.brands.length) for (const p of all) if (c.brands.some((b) => b.toLowerCase() === p.brand.toLowerCase())) members.add(p.id);
  if (c?.rule) for (const p of searchProducts(all, c.rule, tax, ss)) members.add(p.id);
  return all.filter((p) => members.has(p.id));
}
