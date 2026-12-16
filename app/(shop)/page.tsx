import { LaunchOfferBanner } from "@/components/LaunchOfferPopup";
import { BUSINESS } from "@/lib/business";
import { LAUNCH_OFFER, launchOfferItems } from "@/lib/launch-offer";
import { brandHref } from "@/lib/brand-pages";
import { Fragment } from "react";
import { InstagramStrip } from "@/components/InstagramStrip";
import { BrandStrip, Banners, CategoryTiles, Countdown, HeroSlider, NewsletterSection, ShopByConcern, TextBlock, TikTokProfile, VideoSection } from "@/components/Home";
import { shopImgDeep } from "@/lib/img-server";
import { autoCategories, hrefIsLive, liveHrefsDeep, liveNav, pruneLinks } from "@/lib/live-nav";
import { CampaignHero, Circles, OffersGrid, PromoTiles } from "@/components/Campaign";
import { ProductCarousel } from "@/components/ProductCarousel";
import { PharmacistBand, PromiseStrip, QuickJump } from "@/components/HomeExtras";
import { publicGrowth } from "@/lib/growth";
import { getGrowth } from "@/lib/growth-store";
import { ProductCard } from "@/components/ProductCard";
import { VideoStrip, VideoWall } from "@/components/Video";
import { getTaxonomy } from "@/lib/catalog";
import { cardsFor, liveCards } from "@/lib/listing";
import { canonical, siteUrl } from "@/lib/seo";
import { listReviews } from "@/lib/growth-store";
import { ReviewsStrip } from "@/components/ReviewsStrip";
import { getLang, getT } from "@/lib/i18n-server";
import { translateDeep } from "@/lib/translate";
import { getLanding, getSettings, getVideoLibrary } from "@/lib/site-store";
import { memo } from "@/lib/memo";
import { BfDoors } from "@/components/BlackFriday";
import { bfPublic } from "@/lib/bf-public";
import { AdventStrip } from "@/components/AdventHero";
import { cleanSection, cleanText } from "@/lib/promo-clean";
import { xmasPublic } from "@/lib/xmas-store";
import { honestTiles, soldBrands } from "@/lib/home-truth";
import type { Section } from "@/lib/site";


// Home page weight: rows and the moving hero are capped so the page stays light on phones.
const HOME_ROW_MAX = 12;
const HOME_HERO_MAX = 16;
export async function generateMetadata() {
  return { ...(await canonical("/")) };
}

export default async function HomePage() {
  const [cards, tax, landing, lib] = await Promise.all([liveCards(), getTaxonomy().then(async (t) => shopImgDeep(await translateDeep(t, await getLang(), ["name"]))), getLanding(), getVideoLibrary()]);
  if (!cards.length)
    return (
      <div className="container-x py-24 text-center">
        <h1 className="text-3xl font-semibold">The shop is being stocked</h1>
        <p className="mt-2 text-muted">Add products from the admin area (/admin) to see them here.</p>
      </div>
    );

  const counts: Record<string, number> = {};
  const catCount: Record<string, number> = {};
  const catImage: Record<string, string> = {};
  const brandCount = new Map<string, number>();
  const brandImage: Record<string, string> = {};
  for (const c of cards) {
    for (const k of c.concerns) counts[k] = (counts[k] ?? 0) + 1;
    catCount[c.category] = (catCount[c.category] ?? 0) + 1;
    if (!catImage[c.category] && c.image && c.inStock) catImage[c.category] = c.image;
    brandCount.set(c.brand, (brandCount.get(c.brand) ?? 0) + 1);
    if (!brandImage[c.brand.toLowerCase()] && c.image && c.inStock) brandImage[c.brand.toLowerCase()] = c.image;
  }
  const topBrands = [...brandCount.entries()].sort((a, b) => b[1] - a[1]).map(([b]) => b);

  const lang = await getLang();
  // Tiles and circles that would lead to an empty category (source or brand switched off) are left out.
  const nav = await liveNav();
  const auto = autoCategories(await getTaxonomy(), nav);
  // Hero slides about a catalog that is switched off (e.g. "Imported from the USA" with no US catalog on) are dropped.
  const usOn = [...nav.originCats.keys()].some((k) => /^from:(us|usa|united states)/.test(k));
  const slideLive = (sl: { href?: string; eyebrow?: string; title?: string; text?: string }) =>
    (!sl.href || hrefIsLive(sl.href, nav) !== false) && (usOn || !/\bimport|\busa\b|\bus beauty|united states|all-in price/i.test(`${sl.eyebrow ?? ""} ${sl.title ?? ""} ${sl.text ?? ""} ${sl.href ?? ""}`));
  // A campaign hero whose end date has passed is not shown; the brand banner takes its place at the top.
  const ended = (s: (typeof landing.sections)[number]) => s.type === "bfhero" && "endsAt" in s && !!s.endsAt && Date.parse(s.endsAt as string) < Date.now();
  if (landing.sections.some((s) => s.enabled && ended(s))) {
    const rest = landing.sections.filter((s) => !ended(s));
    const brand = rest.find((s) => s.type === "hero" && s.enabled);
    landing.sections = brand ? [brand, ...rest.filter((s) => s !== brand)] : rest;
  }
  const promo = await (await import("@/lib/promo-ctx")).promoCtx();
  const onSale = landing.sections.filter((s) => s.enabled).map((s) => (s.type === "hero" ? { ...s, slides: s.slides.filter(slideLive) } : s)).filter((s) => !(s.type === "hero" && !s.slides.length)).map((s) => ("items" in s && Array.isArray(s.items) && (s.type === "tiles" || s.type === "circles" || s.type === "offers") ? { ...s, items: pruneLinks(s.items, nav, auto) } : s)).map((s) => ("items" in s && Array.isArray(s.items) && (s.type === "tiles" || s.type === "offers") ? { ...s, items: honestTiles(s.items, cards) } : s)).filter((s) => !((s.type === "tiles" || s.type === "circles" || s.type === "offers") && !s.items.length)).map((s) => shopImgDeep(liveHrefsDeep(s, nav)))
    // Old campaign copy (Black Friday out of season, Christmas outside Christmas mode…) never shows.
    .map((s) => cleanSection(s, promo)).filter((s): s is NonNullable<typeof s> => !!s);
  // The homepage always shows products: if the saved layout has no product row, add Best sellers and New in under the first banner.
  if (!onSale.some((s) => s.type === "products")) {
    const at = Math.max(0, onSale.findIndex((s) => s.type === "bfhero" || s.type === "hero")) + 1;
    const rowsIn: Section[] = [
      { id: "auto-best", type: "products", enabled: true, eyebrow: "Loved in Lebanon", title: "Best sellers", source: { kind: "tag", value: "favorite" }, limit: 16, sort: "featured", layout: "carousel" },
      { id: "auto-new", type: "products", enabled: true, eyebrow: "Just landed", title: "New in", source: { kind: "newest", value: "" }, limit: 16, sort: "new", layout: "carousel" },
    ];
    onSale.splice(at, 0, rowsIn[0]);
    const mid = Math.min(onSale.length, at + 4);
    onSale.splice(mid, 0, rowsIn[1]);
  }
  const sections = await translateDeep(onSale, lang, ["eyebrow", "title", "text", "cta", "cta2", "badge", "body"]);
  // Product rows, campaign products and reviews are the same for every visitor: worked out at most once a minute.
  const minute = Math.floor(Date.now() / 60_000);
  const rows = await memo(`home:rows:${lang}:${minute}`, 70_000, () => Promise.all(sections.map(async (s) => {
    if (s.type !== "products") return null;
    // A home row shows at most 12 products (about two screens of swiping); the full list is one tap away.
    const lim = Math.min(s.limit, HOME_ROW_MAX);
    const got = await cardsFor(s.source, lim, s.sort);
    // Few products tagged as favourites yet: fall back to the featured skincare picks.
    return s.id === "auto-best" && got.length < 4 ? cardsFor({ kind: "category", value: "skincare" }, lim, "featured") : got;
  })));

  const settings = await getSettings();
  // Latest approved reviews for the "Loved by our customers" section.
  const homeReviews = sections.some((x) => x.type === "reviews")
    ? (await memo(`home:reviews:${minute}`, 70_000, () => listReviews(300))).filter((r) => r.status === "approved" && r.body.length > 20).map((r) => ({ id: r.id, slug: r.slug, product: r.product, rating: r.rating, title: r.title, body: r.body, name: r.name, verified: r.verified, image: cards.find((c) => c.slug === r.slug)?.image }))
    : [];
  // Products for the auto-scrolling campaign banner(s).
  const heroProducts = new Map<string, Awaited<ReturnType<typeof cardsFor>>>();
  for (const s of landing.sections) if (s.type === "bfhero" && s.enabled && s.slider?.enabled) heroProducts.set(s.id, (await memo(`home:hero:${s.id}:${minute}`, 70_000, () => cardsFor(s.slider!.source, s.slider!.limit * 2, "featured"))).filter((c) => c.image && c.inStock).slice(0, Math.min(s.slider.limit, HOME_HERO_MAX)));
  const launchItems = await launchOfferItems().catch(() => []);
  const base = siteUrl();
  const org = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "OnlineStore", "@id": `${base}/#store`, name: settings.store.name, alternateName: ["SuperYou Lebanon", "سوبر يو"], url: `${base}/`, logo: `${base}/brand/superyou-logo.svg`, image: `${base}/opengraph-image`, description: settings.store.tagline, telephone: settings.store.phone, email: settings.store.email, legalName: BUSINESS.legalName, address: { "@type": "PostalAddress", streetAddress: BUSINESS.street, addressLocality: BUSINESS.locality, addressRegion: BUSINESS.region, postalCode: BUSINESS.postalCode, addressCountry: BUSINESS.country },
        // Where we sell and how people reach us: answers "where can I buy … in Lebanon" for search and AI assistants.
        areaServed: { "@type": "Country", name: "Lebanon", identifier: "LB" }, currenciesAccepted: "USD", paymentAccepted: "Cash on delivery", knowsLanguage: ["en", "ar", "fr"],
        contactPoint: [{ "@type": "ContactPoint", contactType: "customer service", telephone: settings.store.phone, availableLanguage: ["English", "Arabic", "French"], areaServed: "LB", ...(settings.store.whatsapp ? { url: `https://wa.me/${settings.store.whatsapp}` } : {}) }],
        sameAs: Object.values(settings.social ?? {}).filter((v): v is string => typeof v === "string" && v.startsWith("http")),
        hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", applicableCountry: "LB", returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow", merchantReturnDays: 7 } },
      { "@type": "WebSite", "@id": `${base}/#website`, url: `${base}/`, name: settings.store.name, inLanguage: ["en", "fr", "ar"], publisher: { "@id": `${base}/#store` }, potentialAction: { "@type": "SearchAction", target: `${base}/shop/?q={search_term_string}`, "query-input": "required name=search_term_string" } },
    ],
  };
  const t = await getT();
  const scanOn = publicGrowth(await getGrowth(), !!(await (await import("@/lib/extras")).anthropicKey())).skinScan.enabled;
  const firstHero = sections.findIndex((x) => x.type === "bfhero" || x.type === "hero");
  const productIdx = new Map<number, number>();
  sections.forEach((x, i) => x.type === "products" && productIdx.set(i, productIdx.size));
  // The pharmacist band goes after the second product row (or halfway down if there are few).
  // "Not sure what you need?" (pharmacist on WhatsApp + SuperScan) sits right after Shop by concern.
  const concernsAt = sections.findIndex((x) => x.type === "concerns");
  const bandAfter = concernsAt >= 0 ? concernsAt : [...productIdx.keys()][1] ?? Math.floor(sections.length / 2);
  // Two rows with the same heading ("Just dropped" twice) get their eyebrow added so each reads as its own.
  const seenTitles = new Set<string>();
  for (const x of sections) if ("title" in x && typeof x.title === "string") {
    const k = x.title.trim().toLowerCase();
    if (k && seenTitles.has(k) && "eyebrow" in x && x.eyebrow) (x as { title: string }).title = `${x.title}: ${x.eyebrow.charAt(0).toUpperCase()}${x.eyebrow.slice(1).toLowerCase()}`;
    seenTitles.add(k);
  }
  const jumpCats = ["skincare", "makeup", "hair", "suncare", "body", "supplements", "baby"];
  const bfCount = cards.filter((c) => c.bf && c.inStock).length;
  const bf = await bfPublic(Date.now(), "");
  const xmas = await xmasPublic().catch(() => null);
  const jumps = [
    ...(xmas?.on ? [{ label: `🎄 ${t("Christmas")}`, href: "/christmas/", hot: true }] : []),
    ...(bfCount ? [{ label: t("Black Friday"), href: "/shop/?bf=1", hot: true }] : []),
    { label: t("Offers"), href: "/shop/?sale=1", hot: !bfCount },
    { label: `💪 ${t("Sports nutrition")}`, href: "/collections/sports-nutrition/" },
    ...jumpCats.map((slug) => tax.categories.find((c) => c.slug === slug)).filter((c) => c && (catCount[c.slug] ?? 0) > 0).map((c) => ({ label: c!.name, href: `/shop/?category=${c!.slug}` })),
    { label: t("Brands A–Z"), href: "/brands/" },
  ];
  const pinned = firstHero >= 0 && sections[firstHero + 1]?.type === "bfhero" ? firstHero + 1 : -1;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org).replace(/</g, "\\u003c") }} />
      {/* While the launch offer runs, it is the first thing on the home page (phones and desktop). */}
      {launchItems.length > 0 && <LaunchOfferBanner items={launchItems} endsAt={LAUNCH_OFFER.endsAt} />}
      {sections.map((s, n) => {
        // A campaign banner placed right after the first one (e.g. the Christmas gift kits) sits directly under it,
        // before the promise strip and quick links.
        if (n === pinned) return null;
        // 1–24 Dec (Christmas mode): a slim advent line takes the main banner's place, so products come first.
        const first = n === firstHero && xmas?.adventHero ? <div key="advent-strip" className={launchItems.length > 0 ? "hidden md:block" : undefined}><AdventStrip day={xmas.adventHero.day} /></div> : renderSection(s, n);
        const el = n === firstHero && pinned > 0 && first ? <Fragment key={`${s.id}-pair`}>{first}{renderSection(sections[pinned], pinned)}</Fragment> : first;
        const wrapped = el && s.hideOnMobile ? <div key={s.id} className="hidden md:block">{el}</div> : el;
        if (!wrapped) return null;
        const extra = [];
        // Right under the first big banner: the promise, then one-tap jumps to the main aisles.
        if (n === firstHero && bf.fx.daily && (bf.phase === "soon" || bf.phase === "live")) extra.push(<BfDoors key="bfdoors" b={bf} />);
        // (The Christmas countdown and gift hunt are in the Christmas bar at the top of every page.)
        if (n === firstHero) extra.push(<PromiseStrip key="promise" t={t} freeOver={settings.delivery.freeThreshold} />, <QuickJump key="jump" t={t} links={jumps} />);
        // Halfway down, an invitation to ask a pharmacist.
        if (n === bandAfter) extra.push(<PharmacistBand key="band" t={t} whatsapp={settings.store.waChat ? settings.store.whatsapp : ""} scan={scanOn} />);
        // Product rows alternate on a soft band so the page reads as distinct chapters.
        const banded = s.type === "products" && (productIdx.get(n) ?? 0) % 2 === 1 ? <div key={s.id} className="bg-[#faf7f8]">{wrapped}</div> : wrapped;
        return extra.length ? [banded, ...extra] : banded;
      })}
      {firstHero < 0 && <><PromiseStrip t={t} freeOver={settings.delivery.freeThreshold} /><QuickJump t={t} links={jumps} /></>}
      <InstagramStrip url={settings.social?.instagram ?? ""} />
    </>
  );

  function renderSection(s: (typeof sections)[number], n: number) {
        switch (s.type) {
          case "bfhero":
            return <CampaignHero key={s.id} {...s} heading={n === firstHero ? "h1" : "h2"} products={s.slider?.enabled ? heroProducts.get(s.id) : undefined} live={bf.phase === "live" ? { day: bf.day, days: bf.days, startsAt: bf.startsAt, endsAt: bf.endsAt, daily: bf.fx.daily } : undefined} />;
          case "tiles":
            return <PromoTiles key={s.id} eyebrow={s.eyebrow} title={s.title} items={s.items} />;
          case "circles":
            return <Circles key={s.id} title={s.title} items={s.items} />;
          case "offers":
            return <OffersGrid key={s.id} eyebrow={s.eyebrow} title={s.title} items={s.items} />;
          case "hero":
            return <HeroSlider key={s.id} slides={s.slides} interval={s.interval} height={s.height} />;
          case "countdown":
            return <Countdown key={s.id} eyebrow={s.eyebrow} title={s.title} endsAt={s.endsAt} href={s.href} />;
          case "products": {
            const items = rows[n] ?? [];
            if (!items.length) return null;
            const href = s.source.kind === "tag" ? `/shop/?tag=${s.source.value}` : s.source.kind === "category" ? `/shop/${s.source.value.split(",")[0]}/` : s.source.kind === "brand" ? brandHref(s.source.value.split(",")[0]) : s.source.kind === "search" ? `/shop/?q=${encodeURIComponent(s.source.value)}` : s.source.kind === "sale" ? "/shop/?sale=1" : s.source.kind === "collection" ? `/collections/${s.source.value}/` : undefined;
            if (s.layout === "grid")
              return (
                <section key={s.id} className="hsec container-x py-8">
                  {s.eyebrow && <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">{s.eyebrow}</p>}
                  <h2 className="mb-5 mt-1 text-2xl font-semibold md:text-3xl">{s.title}</h2>
                  <div className="pgrid grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{items.map((p) => <ProductCard key={p.slug} product={p} />)}</div>
                </section>
              );
            return <ProductCarousel key={s.id} eyebrow={s.eyebrow} title={s.title} products={items} href={href} />;
          }
          case "categories": {
            const list = (s.slugs.length ? s.slugs.map((slug) => tax.categories.find((c) => c.slug === slug)).filter((c) => !!c) : tax.categories.filter((c) => c.menu !== false))
              .map((c) => ({ slug: c!.slug, name: c!.name, image: catImage[c!.slug] || c!.image, count: catCount[c!.slug] ?? 0 }))
              .filter((c) => c.count > 0);
            return <CategoryTiles key={s.id} eyebrow={s.eyebrow} title={s.title} tiles={list} />;
          }
          case "concerns":
            return <ShopByConcern key={s.id} concerns={tax.concerns.filter((c) => counts[c.slug])} counts={counts} eyebrow={s.eyebrow} title={s.title} />;
          case "brands":
            return <BrandStrip key={s.id} title={s.title} brands={soldBrands(s.brands.length ? s.brands : topBrands, cards).slice(0, s.limit)} logos={Object.fromEntries((s.logos ?? []).filter((l) => l.image).map((l) => [l.brand.toLowerCase(), l.image]))} photos={brandImage} />;
          case "reviews": {
            const list = homeReviews.filter((r) => r.rating >= s.minRating).slice(0, s.limit);
            if (list.length < 3) return null;
            return <ReviewsStrip key={s.id} eyebrow={s.eyebrow} title={s.title} reviews={list} />;
          }
          case "banners":
            return <Banners key={s.id} title={s.title} columns={s.columns} items={s.items} />;
          case "video":
            return <VideoSection key={s.id} {...s} />;
          case "text":
            return <TextBlock key={s.id} {...s} />;
          case "newsletter":
            {
              // Signing up here doesn't send a welcome code (only the pop-up does), so no "% off" / "welcome code" promise.
              const promise = /\d+\s?%|welcome\s+(code|offer|discount|gift)/i;
              const title = promise.test(s.title) ? t("Offers, new arrivals and skincare tips") : s.title;
              const text = cleanText(s.text, promo, [promise]) || t("Join on WhatsApp or email for new arrivals, offers and pharmacist tips.");
              return <NewsletterSection key={s.id} title={title} text={text} />;
            }
          case "social": {
            if (s.source === "tiktok-profile") return <TikTokProfile key={s.id} handle={s.handle} eyebrow={s.eyebrow} title={s.title} />;
            const vids = lib.items.filter((v) => v.enabled && (!s.filter.categories.length || v.categories.some((c) => s.filter.categories.includes(c))) && (!s.filter.brands.length || v.brands.some((b) => s.filter.brands.includes(b)))).slice(0, s.limit);
            if (!vids.length) return null;
            const shop = s.display === "shoppable" ? Object.fromEntries(cards.filter((c) => vids.some((v) => v.products.includes(c.slug))).map((c) => [c.slug, c])) : undefined;
            return <div key={s.id} className="container-x">{s.display === "cards" ? <VideoStrip videos={vids} title={s.title} eyebrow={s.eyebrow} /> : <VideoWall videos={vids} title={s.title} eyebrow={s.eyebrow} shop={shop} />}</div>;
          }
        }
  }
}
