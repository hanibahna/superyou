import { fullName } from "@/lib/data/catalog";
import { getT } from "@/lib/i18n-server";
import { isSubscribable } from "@/lib/subscribable";
import { shopImg } from "@/lib/img-server";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { RecentlyViewed } from "@/components/Growth";
import { ProductCard } from "@/components/ProductCard";
import { Reviews } from "@/components/Reviews";
import { stepOf } from "@/lib/growth";
import { getGrowth, productReviews } from "@/lib/growth-store";
import { toCards } from "@/lib/listing";
import { ProductCarousel } from "@/components/ProductCarousel";
import { VideoPlayer, VideoStrip, isVertical } from "@/components/Video";
import { HowToUse } from "@/components/HowToUse";
import { QuickHelp } from "@/components/QuickHelp";
import { TipLine } from "@/components/TipLine";
import { sectionFor } from "@/lib/extras";
import { getGroupBySlug, getProductDetail, getTaxonomy } from "@/lib/catalog";
import { money } from "@/lib/format";
import { liveCards } from "@/lib/listing";
import { liveProducts } from "@/lib/pricing";
import { canonical, siteUrl } from "@/lib/seo";
import { getRoutine, getSettings, getVideoLibrary } from "@/lib/site-store";
import { getLang } from "@/lib/i18n-server";
import { translateMany } from "@/lib/translate";
import { BuyBox } from "./BuyBox";
import { MARKET } from "@/lib/market-mode";
import { ProductQuestions } from "@/components/market/ProductQuestions";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = ((s) => { try { return decodeURIComponent(s); } catch { return s; } })((await params).slug);
  const [p] = await getGroupBySlug(slug);
  if (!p) return {};
  const d = await getProductDetail(p.id);
  const desc = (d?.description || `${fullName(p.brand, p.name)} at SuperYou Lebanon.`).replace(/\s+/g, " ").slice(0, 155);
  return {
    // "in Lebanon": how people here search ("cerave cream lebanon", "… price in lebanon").
    title: `${fitTitle(`${fullName(p.brand, p.name)}${p.size ? ` ${p.size}` : ""}`, 56)} in Lebanon`,
    description: `${desc}${desc.length >= 155 ? "…" : ""}`,
    ...(await canonical(`/products/${slug}/`)),
    openGraph: { type: "website", title: `${fullName(p.brand, p.name)}`, description: desc, images: d?.images?.slice(0, 1).map((x) => siteUrl() + (shopImg(x) ?? "")) ?? [] },
  };
}

export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string }> }) {
  const tx = await getT();
  const slug = ((s) => { try { return decodeURIComponent(s); } catch { return s; } })((await params).slug);
  const [raw, live] = await Promise.all([getGroupBySlug(slug), liveProducts()]);
  // Show live (sale) prices.
  const variants = raw.map((v) => live.byId.get(v.id)).filter((v): v is NonNullable<typeof v> => !!v) // hidden catalogs/brands are excluded
    .map(({ source: _s, cost: _cost, collections: _c, ...v }) => ({ ...v, image: shopImg(v.image) })); // the supplier's name never reaches the browser
  if (!variants.length) {
    const kept = live.dupOf.get(slug); // same product shown under the other catalog's listing
    if (kept) permanentRedirect(`/products/${kept}/`);
    // Old web addresses that carried a supplier code.
    const moved = await (await import("@/lib/db")).db.cmd<string | null>(["HGET", "slugmove", slug]).catch(() => null);
    if (moved) permanentRedirect(`/products/${moved}/`);
    notFound();
  }
  const wanted = (await searchParams).v;
  const initial = variants.find((v) => v.id === wanted) ?? variants.find((v) => v.inStock) ?? variants[0];
  const [detail, { categories, concerns }, cards, settings, lib, growth, reviews, routine] = await Promise.all([getProductDetail(initial.id), getTaxonomy(), liveCards(), getSettings(), getVideoLibrary(), getGrowth(), productReviews(slug), getRoutine()]);
  if (!detail) notFound();
  // Product texts in the visitor's language (translated once by AI, then saved). Ingredients (INCI) stay as they are.
  const lang = await getLang();
  const loc = await translateMany([detail.description, detail.howToUse, ...categories.map((c) => c.name), ...concerns.map((c) => c.name)], lang);
  const L = (s: string) => loc.get(s) ?? s;

  const category = categories.find((c) => c.slug === initial.category);
  // "Pairs well with": other routine steps, same brand first, in stock.
  const myStep = stepOf(initial, routine.steps);
  const pairs: typeof cards = [];
  if (myStep) {
    const seen = new Set<string>([myStep]);
    const pool = [...cards.filter((c) => c.brand === initial.brand), ...cards.filter((c) => c.brand !== initial.brand && c.category === initial.category)];
    for (const c of pool) {
      if (!c.inStock || c.slug === initial.slug) continue;
      const st = stepOf(c, routine.steps);
      if (st && !seen.has(st)) (seen.add(st), pairs.push(c));
      if (pairs.length >= 3) break;
    }
  }
  // Related: the same kind of product for the same concern first (an acne serum → other acne serums and
  // treatments), then the same brand. Same category only; other sizes of this product left out.
  const TYPES = ["serum", "cream", "cleanser", "gel", "foam", "sunscreen", "spf", "fluid", "shampoo", "conditioner", "mask", "toner", "lotion", "oil", "balm", "micellar", "scrub", "mist", "spray", "ampoule", "eye", "lip", "deodorant", "capsule", "tablet", "syrup"];
  const typeOf = (n: string) => TYPES.filter((x) => n.toLowerCase().includes(x));
  const myTypes = typeOf(initial.name);
  const myConcerns = new Set(initial.concerns);
  const related = cards
    .filter((c) => c.slug !== initial.slug && c.inStock && c.category === initial.category && c.name !== initial.name)
    .map((c) => ({ c, score: 3 * c.concerns.filter((x) => myConcerns.has(x)).length + 2 * Number(typeOf(c.name).some((x) => myTypes.includes(x))) + 2 * Number(c.brand === initial.brand) + Number(c.tags.includes("favorite")) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((x) => x.c);
  // Description etc. are shared by all sizes/shades of an item.
  const gallery = Array.from(new Set([...detail.images.map((x) => shopImg(x)!), ...variants.map((v) => v.image).filter((x): x is string => !!x)]));
  // How long this product lasts (AI estimate): sets the subscription frequency, or no subscription at all.
  const life = await (await import("@/lib/lifespan")).getLife(slug);
  const subOk = (life ? life.every > 0 : isSubscribable(initial)) && (!growth.subscribe.collection || (await (await import("@/lib/listing")).collectionMembers(growth.subscribe.collection)).some((p) => variants.some((v) => v.id === p.id)));
  const sec0 = await sectionFor(initial.category);
  const ptips = (await import("@/lib/tips")).productTips({ name: `${initial.name} ${initial.brand}`, category: initial.category, concerns: [...initial.concerns, ...initial.concerns.map((c) => concerns.find((x) => x.slug === c)?.name ?? "")], text: `${detail.ingredients ?? ""}` });
  // Tips on every product page, most specific first: this kind of product (from its name), the
  // pharmacist guide's cautions for this product, then its category and concerns, then the section's own tips.
  const g0 = await (await import("@/lib/product-guide")).getGuide(slug).catch(() => null);
  const tipsAll = [...ptips];
  for (const c of g0?.cautions ?? []) if (tipsAll.length < 4 && c.length < 180 && !tipsAll.includes(c)) tipsAll.push(c);
  const { tipsFor } = await import("@/lib/tips");
  for (const c of tipsFor([initial.category, ...initial.concerns.map((c) => concerns.find((x) => x.slug === c)?.name ?? c)])) if (tipsAll.length < 4 && !tipsAll.includes(c)) tipsAll.push(c);
  for (const c of sec0?.tips ?? []) if (tipsAll.length < 3 && !tipsAll.includes(c)) tipsAll.push(c);
  const sec = { banner: sec0?.banner ?? { title: "", cta: "", href: "", bg: "" }, tips: tipsAll };
  const how = detail.video;
  // Our own videos about this product (linked in the Video library, or whose caption mentions its brand, name or ingredient).
  const videos = lib.show.product ? (await import("@/lib/video-match")).videosForProduct(lib.items, { slug: initial.slug, brand: initial.brand, name: initial.name, category: initial.category, concerns: initial.concerns }) : [];

  // Structured data so Google and AI assistants can read price, availability, reviews, how to use and videos.
  const guide = await (await import("@/lib/product-guide")).getGuide(slug);
  const vids = await (await import("@/lib/youtube")).cachedVideos(slug);
  const code = (initial.barcode ?? "").replace(/\D/g, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${siteUrl()}/products/${slug}/#product`,
    url: `${siteUrl()}/products/${slug}/`,
    name: `${fullName(initial.brand, initial.name)}`,
    brand: { "@type": "Brand", name: initial.brand },
    image: gallery.slice(0, 5).map((x) => (x.startsWith("/") ? siteUrl() + x : x)),
    description: (detail.description || `${fullName(initial.brand, initial.name)}, original, delivered across Lebanon by SuperYou.`).slice(0, 5000),
    ...(category ? { category: category.name } : {}),
    ...(initial.sku ? { sku: initial.sku } : {}),
    ...(code.length === 13 ? { gtin13: code } : code.length === 12 ? { gtin12: code } : code.length === 8 ? { gtin8: code } : code.length === 14 ? { gtin14: code } : {}),
    ...(initial.size ? { size: initial.size } : {}),
    ...(reviews.length ? { review: reviews.slice(0, 5).map((r) => ({ "@type": "Review", reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 }, author: { "@type": "Person", name: r.name || "SuperYou customer" }, datePublished: r.createdAt.slice(0, 10), ...(r.title ? { name: r.title } : {}), reviewBody: r.body.slice(0, 1000) })) } : {}),
    ...(vids.length ? { subjectOf: vids.map((v) => ({ "@type": "VideoObject", name: v.title, embedUrl: `https://www.youtube.com/embed/${v.id}`, contentUrl: `https://www.youtube.com/watch?v=${v.id}`, thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, ...(v.lang ? { inLanguage: v.lang } : {}), description: `${v.title} (${v.channel})`, uploadDate: initial.updatedAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10) })) } : {}),
    ...(reviews.length ? { aggregateRating: { "@type": "AggregateRating", ratingValue: +(reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1), reviewCount: reviews.length } } : {}),
    offers: variants.filter((v) => v.price > 0).map((v) => ({
      "@type": "Offer",
      url: variants.length > 1 ? `${siteUrl()}/products/${slug}/?v=${v.id}` : `${siteUrl()}/products/${slug}/`,
      seller: { "@type": "Organization", name: settings.store.name },
      shippingDetails: { "@type": "OfferShippingDetails", shippingDestination: { "@type": "DefinedRegion", addressCountry: "LB" }, shippingRate: { "@type": "MonetaryAmount", value: settings.delivery.fee, currency: "USD" }, deliveryTime: { "@type": "ShippingDeliveryTime", handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" }, transitTime: { "@type": "QuantitativeValue", minValue: 2, maxValue: 4, unitCode: "DAY" }, businessDays: { "@type": "OpeningHoursSpecification", dayOfWeek: ["https://schema.org/Monday", "https://schema.org/Tuesday", "https://schema.org/Wednesday", "https://schema.org/Thursday", "https://schema.org/Friday", "https://schema.org/Saturday"] } } },
      hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", applicableCountry: "LB", returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow", merchantReturnDays: 7, returnMethod: "https://schema.org/ReturnByMail", returnFees: "https://schema.org/FreeReturn" },
      sku: v.sku,
      name: v.variant ?? v.size,
      price: v.price,
      priceCurrency: "USD",
      availability: v.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {guide?.steps?.length ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "HowTo", name: `How to use ${fullName(initial.brand, initial.name)}`, ...(guide.goodFor ? { description: guide.goodFor } : {}), supply: [{ "@type": "HowToSupply", name: `${fullName(initial.brand, initial.name)}` }], step: guide.steps.map((t, i) => ({ "@type": "HowToStep", position: i + 1, text: t })), about: { "@id": `${siteUrl()}/products/${slug}/#product` } }).replace(/</g, "\\u003c") }} /> : null}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl()}/` }, ...(category ? [{ "@type": "ListItem", position: 2, name: category.name, item: `${siteUrl()}/shop/${category.slug}/` }] : []), { "@type": "ListItem", position: category ? 3 : 2, name: initial.name }] }).replace(/</g, "\\u003c") }} />
      <div className="container-x py-4 md:py-8">
        <nav className="mb-3 line-clamp-1 text-xs text-muted">
          <Link href="/" className="hover:underline">Home</Link> /{" "}
          {category && <><Link href={`/shop/${category.slug}/`} className="hover:underline">{L(category.name)}</Link> / </>}
          <span>{initial.name}</span>
        </nav>
        {/* Tips for this product: at the top of the page on phones and computers. */}
        {!MARKET && <div><TipLine tips={sec.tips} slug={slug} name={fullName(initial.brand, initial.name)} banner={{ ...sec.banner, href: "" }} /></div>}

        <BuyBox market={MARKET ? await (await import("@/lib/market")).marketFor(variants) : undefined} rule={MARKET ? (await import("@/lib/market-promise")).ruleFor((await (await import("@/lib/market")).getCfg()).productRules, initial.category) : undefined} underImage={<HowToUse slug={slug} name={initial.name} brand={initial.brand} how={L(detail.howToUse) ?? ""} tips={ptips} initialGuide={await (await import("@/lib/product-guide")).getGuide(slug)} ours={videos.map((v) => ({ id: v.id, url: v.url, title: v.title, thumbnail: v.thumbnail }))} />} subOk={subOk} life={life && life.every ? { days: life.days, every: life.every, basis: life.basis } : null} variants={variants} initialId={initial.id} preselected={!!wanted && variants.some((x) => x.id === wanted)} gallery={gallery} concernNames={Object.fromEntries(concerns.map((c) => [c.slug, L(c.name)]))} freeOver={settings.delivery.freeThreshold > 0 ? money(settings.delivery.freeThreshold) : ""}>
          {MARKET && <div className="mt-6"><TipLine tips={sec.tips} slug={slug} name={fullName(initial.brand, initial.name)} banner={{ ...sec.banner, href: "" }} /></div>}
          <div className="mt-8 divide-y divide-line border-y border-line">
            {detail.description && <Section title={tx("Description")} open>{L(detail.description)}</Section>}
            {(detail.howToUse || how) && (
              <Section title={tx("Directions on the pack")} open={!!how}>
                {how && (
                  <div className={`mb-4 overflow-hidden rounded-xl bg-black ${isVertical(how) ? "mx-auto aspect-[9/16] max-w-xs" : "aspect-video"}`}>
                    <VideoPlayer url={how} title={`How to use ${initial.name}`} />
                  </div>
                )}
                {L(detail.howToUse)}
              </Section>
            )}
            {detail.ingredients && <Section title={tx("Ingredients")}>{detail.ingredients}</Section>}
            <Section title={tx("Delivery & returns")}>
              {settings.pages.delivery?.body || "See our delivery and returns policy."}
            </Section>
          </div>
        </BuyBox>
      </div>
      {pairs.length > 0 && (
        <section className="container-x py-8">
          <h2 className="text-xl font-semibold">{tx("Pairs well with")}</h2>
          <p className="mb-4 text-sm text-muted">Complete the routine{growth.bundles.enabled ? ` — ${growth.bundles.minSteps} different steps in your bag get ${growth.bundles.percent}% off` : ""}.</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{toCards(pairs).map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </section>
      )}
      {MARKET && <ProductQuestions productIds={variants.map((v) => v.id)} initial={await (await import("@/lib/market-extra")).publicQa(variants.map((v) => v.id))} />}
      {growth.reviews.enabled && <Reviews slug={slug} product={`${fullName(initial.brand, initial.name)}`} reviews={reviews.map(({ id, rating, title, body, name, skinType, photo, verified, createdAt, reply }) => ({ id, rating, title, body, name, skinType, photo, verified, createdAt, reply }))} />}
      {/* One help row after the reviews: a pharmacist on WhatsApp about this product, or the AI advisor. */}
      <div className="container-x py-6">
        <QuickHelp minimal product={fullName(initial.brand, initial.name)} className="rounded-2xl border border-line p-3" />
      </div>
      <ProductCarousel eyebrow="You may also like" title={tx("Related products")} products={related} />
      <RecentlyViewed exclude={slug} />
    </>
  );
}

function Section({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
        {title}
        <span className="text-muted transition group-open:rotate-45">+</span>
      </summary>
      <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted">{children}</div>
    </details>
  );
}

/** Search titles: up to 70 characters, cut at a word, never mid-word ("50m"). */
function fitTitle(t: string, max = 70): string {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,–-]+$/, "");
}
