import { getTaxonomy } from "@/lib/catalog";
import { cardsFor, liveCards } from "@/lib/listing";
import { getLang, getT } from "@/lib/i18n-server";
import { translateDeep } from "@/lib/translate";
import { getLanding, getSettings } from "@/lib/site-store";
import { memo } from "@/lib/memo";
import { autoCategories, hrefIsLive, liveHrefsDeep, liveNav, pruneLinks } from "@/lib/live-nav";
import { shopImgDeep } from "@/lib/img-server";
import { cleanSection, cleanText } from "@/lib/promo-clean";
import { honestTiles, soldBrands } from "@/lib/home-truth";
import { listReviews } from "@/lib/growth-store";
import { publicGrowth } from "@/lib/growth";
import { getGrowth } from "@/lib/growth-store";
import { bfPublic } from "@/lib/bf-public";
import { xmasPublic } from "@/lib/xmas-store";
import type { Section } from "@/lib/site";

// The home page as customers get it, worked out ONCE for both the website (app/(shop)/page.tsx) and the
// iPhone app (/api/app/v1/home): the same blocks, in the same order, with the same clean-ups. Anything changed
// here (or in Admin → Homepage) shows on both.

/** A home row shows at most 12 products (about two screens of swiping); the full list is one tap away. */
export const HOME_ROW_MAX = 12;
export const HOME_HERO_MAX = 16;

export async function homeFeed() {
  const [cards, rawTax, landing] = await Promise.all([liveCards(), getTaxonomy(), getLanding()]);
  const lang = await getLang();
  const t = await getT();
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

  // Tiles and circles that would lead to an empty category (source or brand switched off) are left out.
  const nav = await liveNav();
  const auto = autoCategories(rawTax, nav);
  // Hero slides about a catalog that is switched off (e.g. "Imported from the USA" with no US catalog on) are dropped.
  const usOn = [...nav.originCats.keys()].some((k) => /^from:(us|usa|united states)/.test(k));
  const slideLive = (sl: { href?: string; eyebrow?: string; title?: string; text?: string }) =>
    (!sl.href || hrefIsLive(sl.href, nav) !== false) && (usOn || !/\bimport|\busa\b|\bus beauty|united states|all-in price/i.test(`${sl.eyebrow ?? ""} ${sl.title ?? ""} ${sl.text ?? ""} ${sl.href ?? ""}`));
  // A campaign hero whose end date has passed is not shown; the brand banner takes its place at the top.
  let all = landing.sections;
  const ended = (s: (typeof all)[number]) => s.type === "bfhero" && "endsAt" in s && !!s.endsAt && Date.parse(s.endsAt as string) < Date.now();
  if (all.some((s) => s.enabled && ended(s))) {
    const rest = all.filter((s) => !ended(s));
    const brand = rest.find((s) => s.type === "hero" && s.enabled);
    all = brand ? [brand, ...rest.filter((s) => s !== brand)] : rest;
  }
  const promo = await (await import("@/lib/promo-ctx")).promoCtx();
  const onSale = all.filter((s) => s.enabled).map((s) => (s.type === "hero" ? { ...s, slides: s.slides.filter(slideLive) } : s)).filter((s) => !(s.type === "hero" && !s.slides.length)).map((s) => ("items" in s && Array.isArray(s.items) && (s.type === "tiles" || s.type === "circles" || s.type === "offers") ? { ...s, items: pruneLinks(s.items, nav, auto) } : s)).map((s) => ("items" in s && Array.isArray(s.items) && (s.type === "tiles" || s.type === "offers") ? { ...s, items: honestTiles(s.items, cards) } : s)).filter((s) => !((s.type === "tiles" || s.type === "circles" || s.type === "offers") && !s.items.length)).map((s) => shopImgDeep(liveHrefsDeep(s, nav)))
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
    onSale.splice(Math.min(onSale.length, at + 4), 0, rowsIn[1]);
  }
  const sections = await translateDeep(onSale, lang, ["eyebrow", "title", "text", "cta", "cta2", "badge", "body"]);
  // Two rows with the same heading ("Just dropped" twice) get their eyebrow added so each reads as its own.
  const seenTitles = new Set<string>();
  for (const x of sections) if ("title" in x && typeof x.title === "string") {
    const k = x.title.trim().toLowerCase();
    if (k && seenTitles.has(k) && "eyebrow" in x && x.eyebrow) (x as { title: string }).title = `${x.title}: ${x.eyebrow.charAt(0).toUpperCase()}${x.eyebrow.slice(1).toLowerCase()}`;
    seenTitles.add(k);
  }

  // Product rows, campaign products and reviews are the same for every visitor: worked out at most once a minute.
  const minute = Math.floor(Date.now() / 60_000);
  const rows = await memo(`home:rows:${lang}:${minute}`, 70_000, () => Promise.all(sections.map(async (s) => {
    if (s.type !== "products") return null;
    const lim = Math.min(s.limit, HOME_ROW_MAX);
    const got = await cardsFor(s.source, lim, s.sort);
    // Few products tagged as favourites yet: fall back to the featured skincare picks.
    return s.id === "auto-best" && got.length < 4 ? cardsFor({ kind: "category", value: "skincare" }, lim, "featured") : got;
  })));
  const heroProducts = new Map<string, Awaited<ReturnType<typeof cardsFor>>>();
  for (const s of sections) if (s.type === "bfhero" && s.slider?.enabled) heroProducts.set(s.id, (await memo(`home:hero:${s.id}:${minute}`, 70_000, () => cardsFor(s.slider!.source, s.slider!.limit * 2, "featured"))).filter((c) => c.image && c.inStock).slice(0, Math.min(s.slider.limit, HOME_HERO_MAX)));
  const homeReviews = sections.some((x) => x.type === "reviews")
    ? (await memo(`home:reviews:${minute}`, 70_000, () => listReviews(300))).filter((r) => r.status === "approved" && r.body.length > 20).map((r) => ({ id: r.id, slug: r.slug, product: r.product, rating: r.rating, title: r.title, body: r.body, name: r.name, verified: r.verified, image: cards.find((c) => c.slug === r.slug)?.image }))
    : [];

  const settings = await getSettings();
  const scanOn = publicGrowth(await getGrowth(), !!(await (await import("@/lib/extras")).anthropicKey())).skinScan.enabled;
  const firstHero = sections.findIndex((x) => x.type === "bfhero" || x.type === "hero");
  // A campaign banner placed right after the first one (e.g. the Christmas gift kits) sits directly under it.
  const pinned = firstHero >= 0 && sections[firstHero + 1]?.type === "bfhero" ? firstHero + 1 : -1;
  const productIdx = new Map<number, number>();
  sections.forEach((x, i) => x.type === "products" && productIdx.set(i, productIdx.size));
  // "Not sure what you need?" (pharmacist on WhatsApp + SuperScan) sits right after Shop by concern,
  // otherwise after the second product row (or halfway down if there are few).
  const concernsAt = sections.findIndex((x) => x.type === "concerns");
  const bandAfter = concernsAt >= 0 ? concernsAt : [...productIdx.keys()][1] ?? Math.floor(sections.length / 2);

  // One-tap jumps to the main aisles, right under the first banner.
  const bf = await bfPublic(Date.now(), "");
  const xmas = await xmasPublic().catch(() => null);
  const bfCount = cards.filter((c) => c.bf && c.inStock).length;
  const tax = shopImgDeep(await translateDeep(rawTax, lang, ["name"]));
  const jumpCats = ["skincare", "makeup", "hair", "suncare", "body", "supplements", "baby"];
  const jumps = [
    ...(xmas?.on ? [{ label: `🎄 ${t("Christmas")}`, href: "/christmas/", hot: true }] : []),
    ...(bfCount ? [{ label: t("Black Friday"), href: "/shop/?bf=1", hot: true }] : []),
    { label: t("Offers"), href: "/shop/?sale=1", hot: !bfCount },
    { label: `💪 ${t("Sports nutrition")}`, href: "/collections/sports-nutrition/" },
    ...jumpCats.map((slug) => tax.categories.find((c) => c.slug === slug)).filter((c) => c && (catCount[c.slug] ?? 0) > 0).map((c) => ({ label: c!.name, href: `/shop/?category=${c!.slug}` })),
    { label: t("Brands A–Z"), href: "/brands/" },
  ];

  // Signing up to the newsletter block doesn't send a welcome code (only the pop-up does), so no "% off" / "welcome code" promise.
  const newsletterPromise = /\d+\s?%|welcome\s+(code|offer|discount|gift)/i;
  const newsletter = (s: { title: string; text: string }) => ({
    title: newsletterPromise.test(s.title) ? t("Offers, new arrivals and skincare tips") : s.title,
    text: cleanText(s.text, promo, [newsletterPromise]) || t("Join on WhatsApp or email for new arrivals, offers and pharmacist tips."),
  });
  const brandsFor = (s: { brands: string[]; limit: number }) => soldBrands(s.brands.length ? s.brands : topBrands, cards).slice(0, s.limit);

  return { cards, tax, nav, lang, t, settings, sections, rows, heroProducts, homeReviews, counts, catCount, catImage, brandImage, topBrands, firstHero, pinned, productIdx, bandAfter, jumps, bf, xmas, scanOn, newsletter, brandsFor };
}

/** The pharmacist band's words (website and app). */
export const PHARMACIST_BAND = {
  eyebrow: "Pharmacist-picked",
  title: "Not sure what your skin needs?",
  text: "Ask our pharmacists on WhatsApp. They answer for free and build a routine around your skin, your budget and what you already use.",
};
