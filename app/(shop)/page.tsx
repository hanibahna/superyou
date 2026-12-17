import { LaunchOfferBanner } from "@/components/LaunchOfferPopup";
import { BUSINESS } from "@/lib/business";
import { LAUNCH_OFFER, launchOfferItems } from "@/lib/launch-offer";
import { brandHref } from "@/lib/brand-pages";
import { Fragment } from "react";
import { InstagramStrip } from "@/components/InstagramStrip";
import { BrandStrip, Banners, CategoryTiles, Countdown, HeroSlider, NewsletterSection, ShopByConcern, TextBlock, TikTokProfile, VideoSection } from "@/components/Home";
import { CampaignHero, Circles, OffersGrid, PromoTiles } from "@/components/Campaign";
import { ProductCarousel } from "@/components/ProductCarousel";
import { PharmacistBand, PromiseStrip, QuickJump } from "@/components/HomeExtras";
import { ProductCard } from "@/components/ProductCard";
import { VideoStrip, VideoWall } from "@/components/Video";
import { liveCards } from "@/lib/listing";
import { canonical, siteUrl } from "@/lib/seo";
import { ReviewsStrip } from "@/components/ReviewsStrip";
import { homeFeed } from "@/lib/home-feed";
import { getVideoLibrary } from "@/lib/site-store";
import { BfDoors } from "@/components/BlackFriday";
import { AdventStrip } from "@/components/AdventHero";
import { MARKET } from "@/lib/market-mode";
import { MarketHome } from "@/components/market/MarketHome";


export async function generateMetadata() {
  return { ...(await canonical("/")) };
}

export default async function HomePage() {
  // Marketplace copy: a marketplace home page (search, category boxes, deals, compare sellers, shops).
  if (MARKET) return <MarketHome />;
  const [cards0, lib] = await Promise.all([liveCards(), getVideoLibrary()]);
  if (!cards0.length)
    return (
      <div className="container-x py-24 text-center">
        <h1 className="text-3xl font-semibold">The shop is being stocked</h1>
        <p className="mt-2 text-muted">Add products from the admin area (/admin) to see them here.</p>
      </div>
    );
  // Same blocks, order and clean-ups as the iPhone app's home (lib/home-feed.ts).
  const { cards, tax, t, settings, sections, rows, heroProducts, homeReviews, counts, catCount, catImage, brandImage, firstHero, pinned, productIdx, bandAfter, jumps, bf, xmas, scanOn, newsletter, brandsFor } = await homeFeed();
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
            return <BrandStrip key={s.id} title={s.title} brands={brandsFor(s)} logos={Object.fromEntries((s.logos ?? []).filter((l) => l.image).map((l) => [l.brand.toLowerCase(), l.image]))} photos={brandImage} />;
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
          case "newsletter": {
            const nl = newsletter(s);
            return <NewsletterSection key={s.id} title={nl.title} text={nl.text} />;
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
