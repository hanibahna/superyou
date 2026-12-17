import Link from "next/link";
import { ProductCarousel } from "@/components/ProductCarousel";
import { BuyAgain, RecentlyViewed } from "@/components/Growth";
import { getTaxonomy } from "@/lib/catalog";
import { discountPct } from "@/lib/data/catalog";
import { money } from "@/lib/format";
import { imgUrl } from "@/lib/img";
import { liveCards, type CardItem } from "@/lib/listing";
import { allOffers, applyBestOffers, baseDeliveryDays, getCfg, liveDeal, SELF_SELLER, sellers } from "@/lib/market";
import { getSettings } from "@/lib/site-store";
import { isSupplement } from "@/lib/supplements";

// Marketplace home page (marketplace copy only), laid out like a big marketplace:
// search first, category boxes, today's deals, "compare sellers", shops, best sellers, brands, sell with us.

const img = (p: CardItem, w = 300) => imgUrl(p.image, w);
const href = (p: CardItem) => `/products/${p.slug}/`;
/** Up to n products, one per brand where possible, never two of the same item. */
function distinct(items: CardItem[], n: number) {
  const out: CardItem[] = [], brands = new Set<string>(), slugs = new Set<string>();
  for (const p of items) { if (out.length >= n) break; if (brands.has(p.brand) || slugs.has(p.slug)) continue; brands.add(p.brand); slugs.add(p.slug); out.push(p); }
  for (const p of items) { if (out.length >= n) break; if (!slugs.has(p.slug)) { slugs.add(p.slug); out.push(p); } }
  return out;
}
// Well-known brands first (what shoppers recognise in a category box), then reviews and savings.
const TOP = /la roche|cerave|vichy|av[eè]ne|bioderma|eucerin|uriage|nuxe|svr|isdin|filorga|caudalie|ducray|klorane|mustela|the ordinary|cosrx|maybelline|l.or[eé]al|essence|nyx|dior|chanel|lanc[oô]me|olaplex|moroccanoil|optimum|myprotein|biotech|chicco|philips|oral-b|colgate|sensodyne|garnier|nivea|neutrogena|kerastase|k[eé]rastase|sebamed|bepanthen/i;
// Feeds sometimes file a protein powder or capsules under a beauty shelf: keep those out of beauty boxes.
const BEAUTY = new Set(["skincare", "suncare", "makeup", "hair", "body", "nails", "fragrance", "men"]);
const OFF_BEAUTY = /\b(whey|protein|creatine|bcaa|eaa|glutamine|amino|isolate|mass gainer|pre-?workout|capsules?|caps|tablets?|softgels?|gummies|sachets?|effervescent)\b/i;
const SPORT_BRANDS = /biotech usa|optimum nutrition|myprotein|muscletech|dymatize|applied nutrition|scitec|olimp|bsn|rule ?1|cellucor|universal nutrition|mutant|grenade/i;
const onShelf = (p: CardItem) => !(BEAUTY.has(p.category) && (OFF_BEAUTY.test(p.name) || SPORT_BRANDS.test(p.brand) || isSupplement({ ...p, category: "body" })));
const score = (p: CardItem) => (TOP.test(p.brand) ? 1000 : 0) + (p.reviewCount ?? 0) * 3 + (p.rating ?? 0) + (discountPct(p) ?? 0) / 10;

function Thumb({ p, size = "h-20 md:h-28" }: { p: CardItem; size?: string }) {
  return (
    <Link href={href(p)} className="group block min-w-0">
      <div className={`${size} flex items-center justify-center overflow-hidden rounded-lg bg-[#f6f6f6]`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img(p) ? <img src={img(p)} alt="" loading="lazy" className="h-full w-full object-contain mix-blend-multiply transition group-hover:scale-105" /> : null}
      </div>
      <p className="mt-1 line-clamp-1 text-xs text-muted">{p.brand}</p>
    </Link>
  );
}

function Box({ title, items, more, moreHref }: { title: string; items: CardItem[]; more: string; moreHref: string }) {
  return (
    <section className="flex min-w-0 flex-col rounded-2xl bg-white p-3 shadow-sm md:p-4">
      <h2 className="line-clamp-2 text-base font-bold leading-tight md:text-lg">{title}</h2>
      <div className="mt-3 grid flex-1 grid-cols-2 gap-2 md:gap-3">{distinct(items, 4).map((p) => <Thumb key={p.id} p={p} />)}</div>
      <Link href={moreHref} className="mt-3 text-xs font-semibold text-brand-600 hover:underline md:text-sm">{more}</Link>
    </section>
  );
}

function Row({ title, sub, link, children }: { title: string; sub?: string; link?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-xl font-bold">{title}</h2>
        {sub && <p className="text-sm text-muted">{sub}</p>}
        {link && <Link href={link.href} className="ml-auto text-sm font-semibold text-brand-600 hover:underline">{link.label}</Link>}
      </div>
      <div className="no-scrollbar -mx-1 mt-3 flex gap-3 overflow-x-auto px-1 pb-1">{children}</div>
    </section>
  );
}

export async function MarketHome() {
  const [raw, tax, offers, map, cfg, settings] = await Promise.all([liveCards(), getTaxonomy(), allOffers(), sellers(), getCfg(), getSettings()]);
  // Every card shows the offer a shopper would get (lowest price, its seller and arrival date), as on the listings.
  const cards: CardItem[] = (await applyBestOffers(raw.filter(onShelf), baseDeliveryDays(settings.delivery?.estimate))) as CardItem[];
  const live = cards.filter((c) => c.inStock && c.price > 0 && c.image);
  const banner = cfg.banner?.title && (!cfg.banner.until || cfg.banner.until >= new Date().toISOString().slice(0, 10)) ? cfg.banner : null;
  const byCat = new Map<string, CardItem[]>();
  for (const c of live) byCat.set(c.category, [...(byCat.get(c.category) ?? []), c]);
  for (const list of byCat.values()) list.sort((a, b) => score(b) - score(a));
  const catName = (slug: string) => tax.categories.find((c) => c.slug === slug)?.name ?? slug;
  const topCats = [...byCat.entries()].filter(([, l]) => l.length >= 4).sort((a, b) => b[1].length - a[1].length).map(([k]) => k);
  const boxes = topCats.slice(0, 8);

  // Deals: the biggest real discounts, one per product family.
  const seen = new Set<string>(), perBrand = new Map<string, number>();
  const deals = live.filter((c) => (discountPct(c) ?? 0) >= 10).sort((a, b) => (discountPct(b) ?? 0) - (discountPct(a) ?? 0)).filter((c) => (seen.has(c.slug) ? false : (seen.add(c.slug), true))).filter((c) => { const n = perBrand.get(c.brand) ?? 0; perBrand.set(c.brand, n + 1); return n < 2; }).slice(0, 18);

  // Sellers' own deals (their earlier price and an end date), best saving first.
  const rawById = new Map(raw.map((c) => [c.id, c]));
  const sellerDeals = [...offers].flatMap(([pid, list]) => list.filter((o) => o.stock > 0 && liveDeal(o) && map.get(o.sellerId)?.status === "active").map((o) => ({ c: rawById.get(pid), o }))).filter((x): x is { c: CardItem; o: (typeof x)["o"] } => !!x.c?.image).sort((a, b) => (b.o.wasPrice! - b.o.price) / b.o.wasPrice! - (a.o.wasPrice! - a.o.price) / a.o.wasPrice!).slice(0, 18);

  // Several sellers on one product: lowest price among SuperYou and the active sellers in stock.
  const active = new Set([...map.values()].filter((s) => s.status === "active").map((s) => s.id));
  const cardById = rawById;
  const multi = [...offers].flatMap(([pid, list]) => {
    const c = cardById.get(pid);
    const ok = list.filter((o) => o.stock > 0 && active.has(o.sellerId));
    if (!c || !ok.length || !c.image) return [];
    const prices = [...ok.map((o) => o.price), ...(c.inStock ? [c.price] : [])];
    return [{ c, n: ok.length + (c.inStock ? 1 : 0), from: Math.min(...prices) }];
  }).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n || score(b.c) - score(a.c)).slice(0, 18);

  const offerCount = new Map<string, number>();
  for (const list of offers.values()) for (const o of list) if (o.stock > 0) offerCount.set(o.sellerId, (offerCount.get(o.sellerId) ?? 0) + 1);
  const shops = [{ ...SELF_SELLER, count: live.length }, ...[...map.values()].filter((s) => s.status === "active").map((s) => ({ ...s, count: offerCount.get(s.id) ?? 0 }))];

  const brands = [...live.reduce((m, c) => m.set(c.brand, (m.get(c.brand) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([b]) => b);
  const quick = topCats.slice(0, 10);

  return (
    <div className="bg-[#eef0f2] pb-10">
      {/* Search first: most shoppers on a marketplace come to find one thing. */}
      <section className="bg-gradient-to-b from-[#1f1630] to-[#3b2a55] text-white">
        <div className="container-x pb-10 pt-6 md:pb-14 md:pt-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/70">SuperYou Marketplace</p>
          <h1 className="mt-2 max-w-3xl text-2xl font-bold leading-tight md:text-5xl">Lebanon&apos;s beauty &amp; pharmacy marketplace</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/80 md:text-base">{live.length.toLocaleString("en")} original products from {shops.length} pharmacies and stores. Compare sellers, pay on delivery, one delivery for your whole basket.</p>
          <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
            {quick.map((k) => <Link key={k} href={`/shop/${k}/`} className="shrink-0 rounded-full border border-white/30 px-3 py-1 text-sm hover:bg-white/10">{catName(k)}</Link>)}
          </div>
        </div>
      </section>

      <div className="container-x -mt-4 space-y-5 md:-mt-6">
        {banner && (
          <section className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#f5a524] px-5 py-4 text-ink shadow-sm">
            <div className="min-w-0 flex-1"><p className="text-lg font-bold leading-tight">{banner.title}</p>{banner.text && <p className="text-sm">{banner.text}</p>}</div>
            {banner.href && <Link href={banner.href} className="rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white">{banner.button || "Shop now"}</Link>}
          </section>
        )}
        {/* Category boxes, four products each */}
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {boxes.slice(0, 4).map((k) => <Box key={k} title={catName(k)} items={byCat.get(k)!} more={`Shop all ${catName(k).toLowerCase()}`} moreHref={`/shop/${k}/`} />)}
        </div>

        <BuyAgain />
        <RecentlyViewed />

        {deals.length > 0 && (
          <Row title="Today's deals" sub="Biggest savings right now" link={{ href: "/shop/?sort=discount", label: "See all deals" }}>
            {deals.map((p) => (
              <Link key={p.id} href={href(p)} className="w-40 shrink-0 md:w-44">
                <div className="flex h-40 items-center justify-center rounded-lg bg-[#f6f6f6] md:h-44">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img(p)} alt="" loading="lazy" className="h-full w-full object-contain mix-blend-multiply" />
                </div>
                <p className="mt-2 flex items-center gap-2 text-xs"><span className="rounded bg-[#cc0c39] px-1.5 py-0.5 font-bold text-white">-{discountPct(p)}%</span><span className="font-semibold text-[#cc0c39]">Deal</span></p>
                <p className="mt-1 text-sm"><b>{money(p.price)}</b> <span className="text-xs text-muted line-through">{money(p.compareAt!)}</span></p>
                <p className="line-clamp-2 text-xs text-muted">{p.brand} {p.name}</p>
                {p.mk && <p className="text-[11px] text-muted">Sold by {p.mk.seller}</p>}
              </Link>
            ))}
          </Row>
        )}

        {sellerDeals.length > 0 && (
          <Row title="Seller deals" sub="Limited-time prices from our sellers">
            {sellerDeals.map(({ c, o }) => (
              <Link key={c.id + o.sellerId} href={`${href(c)}?seller=${encodeURIComponent(map.get(o.sellerId)!.slug)}`} className="w-40 shrink-0 md:w-44">
                <div className="flex h-40 items-center justify-center rounded-lg bg-[#f6f6f6] md:h-44">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img(c)} alt="" loading="lazy" className="h-full w-full object-contain mix-blend-multiply" />
                </div>
                <p className="mt-2 flex items-center gap-2 text-xs"><span className="rounded bg-[#cc0c39] px-1.5 py-0.5 font-bold text-white">-{Math.round((1 - o.price / o.wasPrice!) * 100)}%</span><span className="text-muted">ends {new Date(o.dealUntil + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span></p>
                <p className="mt-1 text-sm"><b>{money(o.price)}</b> <span className="text-xs text-muted line-through">{money(o.wasPrice!)}</span></p>
                <p className="line-clamp-2 text-xs text-muted">{c.brand} {c.name}</p>
                <p className="text-[11px] text-muted">Sold by {map.get(o.sellerId)!.name}</p>
              </Link>
            ))}
          </Row>
        )}

        {multi.length > 0 && (
          <Row title="Compare sellers, pay less" sub="Same product, several pharmacies and stores">
            {multi.map(({ c, n, from }) => (
              <Link key={c.id} href={href(c)} className="w-40 shrink-0 md:w-44">
                <div className="flex h-40 items-center justify-center rounded-lg bg-[#f6f6f6] md:h-44">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img(c)} alt="" loading="lazy" className="h-full w-full object-contain mix-blend-multiply" />
                </div>
                <p className="mt-2 line-clamp-2 text-sm">{c.brand} {c.name}</p>
                <p className="mt-1 text-sm">from <b>{money(from)}</b></p>
                <p className="text-xs font-semibold text-brand-600">{n} sellers</p>
              </Link>
            ))}
          </Row>
        )}

        {boxes.length > 4 && (
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
            {boxes.slice(4, 8).map((k) => <Box key={k} title={`Top picks in ${catName(k)}`} items={byCat.get(k)!} more="See more" moreHref={`/shop/${k}/`} />)}
          </div>
        )}

        <Row title="Shop by seller" sub="Every order paid to SuperYou and delivered by SuperYou" link={{ href: "/sell/", label: "Sell on SuperYou" }}>
          {shops.map((s) => (
            <Link key={s.id} href={s.id === SELF_SELLER.id ? "/shop/" : `/sellers/${s.slug}/`} className="w-56 shrink-0 rounded-xl border border-line p-4 hover:border-ink">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-50 text-lg font-bold text-brand-700">{s.name.replace(/^Demo /, "").slice(0, 1)}</div>
              <p className="mt-2 line-clamp-1 font-semibold">{s.name}</p>
              <p className="text-xs text-muted">{s.id === SELF_SELLER.id ? "Zalka · sold and shipped by SuperYou" : `${s.area}${s.ratings ? ` · ★ ${s.rating.toFixed(1)} (${s.ratings})` : ""}`}</p>
              <p className="mt-1 text-xs">{s.count.toLocaleString("en")} products</p>
            </Link>
          ))}
        </Row>

        {topCats.slice(0, 3).map((k) => (
          <div key={k} className="rounded-2xl bg-white p-2 shadow-sm">
            <ProductCarousel eyebrow="Best sellers" title={catName(k)} products={byCat.get(k)!.slice(0, 16)} />
          </div>
        ))}

        <section className="rounded-2xl bg-white p-4 shadow-sm md:p-5">
          <h2 className="text-xl font-bold">Popular brands</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {brands.map((b) => <Link key={b} href={`/shop/?brand=${encodeURIComponent(b)}`} className="rounded-full border border-line px-3 py-1.5 text-sm hover:border-ink">{b}</Link>)}
          </div>
        </section>

        <section className="grid gap-4 rounded-2xl bg-[#1f1630] p-6 text-white md:grid-cols-[1fr_auto] md:items-center md:p-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/60">For pharmacies, beauty stores and brands</p>
            <h2 className="mt-1 text-2xl font-bold">Sell on SuperYou</h2>
            <p className="mt-1 text-sm text-white/80">List from our catalogue in minutes. We bring the customers, collect the payment, pick up and deliver. Paid weekly.</p>
          </div>
          <Link href="/sell/" className="rounded-xl bg-[#f5a524] px-6 py-3 text-center font-bold text-ink hover:bg-[#f0b84a]">Start selling</Link>
        </section>

        <ul className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          {[["🛡️", "Sealed, genuine products", "Authorised distributors only"], ["💵", "Pay on delivery", "Cash or card at your door"], ["🚚", "One delivery", "Every seller in one parcel"], ["↩️", "Returns", "10 days or more, set by each seller"]].map(([i, t, s]) => (
            <li key={t} className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-xl">{i}</p><p className="mt-1 font-semibold">{t}</p><p className="text-xs text-muted">{s}</p></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
