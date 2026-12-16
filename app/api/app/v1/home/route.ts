import { codeShops } from "@/lib/shop-codes";
import { NextResponse } from "next/server";
import { cardsByTag, queryShop } from "@/lib/listing";
import { getLanding } from "@/lib/site-store";
import { homeFeed, PHARMACIST_BAND } from "@/lib/home-feed";
import { siteUrl } from "@/lib/site-url";
import type { ProductSource, Tile } from "@/lib/site";

// Native app home: the SAME sections, in the same order, as the website's home page (Admin → Homepage), from lib/home-feed.ts.
// `sections` is the new feed; `banners`, `categories` and `rows` stay for app builds made before it.
const abs = (u?: string) => (!u ? "" : u.startsWith("http") ? u : `${siteUrl()}${u}`);
// iOS can't draw SVG: the app gets the PNG copies of our home artwork.
const png = (u?: string) => abs(u && /^\/brand\/home\/[\w-]+\.svg$/.test(u) ? u.replace("/brand/home/", "/brand/home/png/").replace(/\.svg$/, ".png") : u);
const tile = (t: Tile) => ({ title: t.title, text: t.text, cta: t.cta, href: t.href, image: png(t.image), bg: t.bg, badge: t.badge });
const card = <T extends { image?: string }>(p: T) => codeShops({ ...p, image: abs(p.image) });
const hrefFor = (s: ProductSource) =>
  s.kind === "tag" ? `/shop/?tag=${s.value}` : s.kind === "category" ? `/shop/?category=${s.value.split(",")[0]}` : s.kind === "brand" ? `/shop/?brand=${encodeURIComponent(s.value.split(",")[0])}`
    : s.kind === "search" ? `/shop/?q=${encodeURIComponent(s.value)}` : s.kind === "sale" ? "/shop/?sale=1" : s.kind === "concern" ? `/shop/?concern=${s.value.split(",")[0]}` : s.kind === "collection" ? `/collections/${s.value}/` : "/shop/";

export async function GET() {
  // The website's home page, worked out by the same function (lib/home-feed.ts): same blocks, same order, same clean-ups.
  const f = await homeFeed();
  const { tax, settings, catCount, catImage, counts } = f;
  const free = settings.delivery.freeThreshold;
  const wa = settings.store.waChat ? settings.store.whatsapp : "";
  const mapOne = (s: (typeof f.sections)[number], n: number) => {
    if (s.hideOnMobile) return null; // hidden on phones on the website too
    switch (s.type) {
      case "bfhero":
        return { type: "campaign", id: s.id, eyebrow: s.eyebrow, title: s.title.replace(/\*/g, ""), text: s.text, badge: s.badge, cta: s.cta, href: s.href, cta2: s.cta2, href2: s.href2, endsAt: s.endsAt, cards: (f.heroProducts.get(s.id) ?? []).map(card) };
      case "hero":
        return { type: "banners", id: s.id, title: "", items: s.slides.map((x) => ({ eyebrow: x.eyebrow, title: x.title, text: x.text, cta: x.cta, href: x.href, image: png(x.image), bg: x.from || "" })) };
      case "banners":
        return { type: "banners", id: s.id, title: s.title, items: s.items.map((x) => ({ eyebrow: "", title: x.title, text: x.text, cta: "", href: x.href, image: png(x.image), bg: "" })) };
      case "circles":
        return { type: "circles", id: s.id, title: s.title, items: s.items.map(tile) };
      case "tiles":
      case "offers":
        return { type: s.type, id: s.id, eyebrow: s.eyebrow, title: s.title, items: s.items.map(tile) };
      case "categories": {
        const list = (s.slugs.length ? s.slugs.map((slug) => tax.categories.find((c) => c.slug === slug)).filter((c) => !!c) : tax.categories.filter((c) => c.menu !== false))
          .filter((c) => (catCount[c!.slug] ?? 0) > 0)
          .map((c) => ({ title: c!.name, text: "", cta: "", href: `/shop/?category=${c!.slug}`, image: abs(catImage[c!.slug] || c!.image), bg: "", badge: "" }));
        return { type: "circles", id: s.id, eyebrow: s.eyebrow, title: s.title, items: list };
      }
      case "concerns":
        return { type: "chips", id: s.id, eyebrow: s.eyebrow, title: s.title, items: tax.concerns.filter((c) => counts[c.slug]).map((c) => ({ title: c.name, href: `/shop/?concern=${c.slug}` })) };
      case "brands":
        return { type: "chips", id: s.id, eyebrow: "", title: s.title, items: f.brandsFor(s).map((b) => ({ title: b, href: `/shop/?brand=${encodeURIComponent(b)}` })) };
      case "products": {
        const items = (f.rows[n] ?? []).map(card);
        return items.length ? { type: "products", id: s.id, eyebrow: s.eyebrow, title: s.title, href: hrefFor(s.source), cards: items } : null;
      }
      case "reviews": {
        const list = f.homeReviews.filter((r) => r.rating >= s.minRating).slice(0, s.limit);
        return list.length < 3 ? null : { type: "reviews", id: s.id, eyebrow: s.eyebrow, title: s.title, reviews: list.map((r) => ({ id: r.id, slug: r.slug, product: r.product, rating: r.rating, title: r.title, body: r.body, name: r.name, verified: !!r.verified, image: abs(r.image) })) };
      }
      case "countdown":
        return s.endsAt && Date.parse(s.endsAt) > Date.now() ? { type: "countdown", id: s.id, eyebrow: s.eyebrow, title: s.title, endsAt: s.endsAt, href: s.href } : null;
      case "text":
        return { type: "text", id: s.id, eyebrow: s.eyebrow, title: s.title, text: s.body, cta: s.cta, href: s.href };
      case "newsletter":
        return { type: "newsletter", id: s.id, ...f.newsletter(s) };
      case "video":
        return s.url ? { type: "text", id: s.id, eyebrow: s.eyebrow, title: s.title, text: s.text, cta: s.cta || "Watch", href: s.href || s.url } : null;
      default:
        return null; // social video walls stay on the website
    }
  };
  type Out = { type: string; id: string; [k: string]: unknown };
  const sections: Out[] = [];
  f.sections.forEach((s, n) => {
    if (n === f.pinned) return; // drawn right under the first banner
    const one = mapOne(s, n) as Out | null;
    if (one) sections.push(one);
    if (n === f.firstHero) {
      if (f.pinned > 0) { const p = mapOne(f.sections[f.pinned], f.pinned) as Out | null; if (p) sections.push(p); }
      // Under the first big banner: the promise, then one-tap jumps to the main aisles (as on the website).
      sections.push({ type: "promise", id: "promise", title: "Reveal the super in you", text: `Every product original. Every question answered. Every order at your door, paid when it arrives.${free > 0 ? ` Free delivery over $${free}.` : ""}` });
      sections.push({ type: "jumps", id: "jumps", title: "", items: f.jumps.map((j) => ({ title: j.label, href: j.href, badge: j.hot ? "hot" : "" })) });
    }
    if (n === f.bandAfter) sections.push({ type: "pharmacist", id: "pharmacist", eyebrow: PHARMACIST_BAND.eyebrow, title: PHARMACIST_BAND.title, text: PHARMACIST_BAND.text, cta: wa ? "Ask a pharmacist" : "", href: wa ? `https://wa.me/${wa}?text=${encodeURIComponent("Hello, I'd like advice from a pharmacist")}` : "", cta2: f.scanOn ? "Try SuperScan" : "Find my routine", href2: f.scanOn ? "/skin-scan/" : "/routine/" });
  });
  if (f.firstHero < 0) sections.unshift({ type: "promise", id: "promise", title: "Reveal the super in you", text: "" }, { type: "jumps", id: "jumps", title: "", items: f.jumps.map((j) => ({ title: j.label, href: j.href, badge: j.hot ? "hot" : "" })) });
  const ig = settings.social?.instagram ?? "";
  const handle = ig.match(/instagram\.com\/([\w.]+)/i)?.[1];
  if (handle) sections.push({ type: "text", id: "instagram", eyebrow: "Instagram", title: `Follow @${handle}`, text: "New arrivals, routines and offers first.", cta: "Open Instagram", href: ig });

  const landing = await getLanding();
  // Older app builds: banners, categories and three rows.
  const hero = landing.sections.find((s) => s.type === "hero" && s.enabled) as { slides: { eyebrow: string; title: string; text: string; cta: string; href: string; image: string }[] } | undefined;
  const circles = landing.sections.find((s) => s.type === "circles" && s.enabled) as { items: { title: string; href: string; image: string; bg: string }[] } | undefined;
  const [best, sale] = await Promise.all([
    cardsByTag("bestseller" as never, 16).catch(() => []),
    queryShop({ sale: true, sort: "discount", perPage: 16 }).then((r) => r.items).catch(() => []),
  ]);
  return NextResponse.json({
    sections,
    banners: (hero?.slides ?? []).map((s) => ({ eyebrow: s.eyebrow, title: s.title, text: s.text, cta: s.cta, href: s.href, image: png(s.image) })),
    categories: (circles?.items ?? []).map((t) => ({ title: t.title, href: t.href, image: png(t.image), bg: t.bg })),
    rows: [
      { title: "On sale", query: "sale=1", items: sale },
      { title: "Best sellers", query: "tag=bestseller", items: best },
    ].filter((r) => r.items.length).map((r) => ({ ...r, items: r.items.map(card) })),
  }, { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=86400" } });
}
