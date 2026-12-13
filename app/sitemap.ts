import { brandHref } from "@/lib/brand-pages";
import type { MetadataRoute } from "next";
import { liveNav } from "@/lib/live-nav";
import { foreignPage } from "@/lib/info-pages";
import { getTaxonomy } from "@/lib/catalog";
import { liveProducts } from "@/lib/pricing";
import { siteUrl } from "@/lib/seo";
import { getCollections, getSettings } from "@/lib/site-store";
import { shopImg } from "@/lib/img-server";
import { GUIDES } from "@/lib/guides";

// One sitemap with every live product page, collection, category, brand and info page.
// (Google accepts up to 50,000 URLs per sitemap; the shop has about 22,000.)
// Built in the background and refreshed hourly, so Google never waits for it.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [live, cols, tax, settings] = await Promise.all([liveProducts(), getCollections(), getTaxonomy(), getSettings()]);
  const nav = await liveNav(); // only categories and collections with something on sale
  const now = new Date();
  // Each product with its photo (image sitemap: product photos show up in Google Images and Shopping).
  const products = new Map<string, { d: Date; img?: string }>();
  for (const p of live.list) {
    const d = p.updatedAt ? new Date(p.updatedAt) : now;
    const prev = products.get(p.slug);
    if (!prev || d > prev.d) {
      const src = shopImg(p.image);
      products.set(p.slug, { d, img: src ? (src.startsWith("/") ? base + src : src) : prev?.img });
    }
  }
  const brands = [...new Set(live.list.map((p) => p.brand))];
  // Every page exists in English, French (/fr) and Arabic (/ar): each entry lists its other languages.
  const alt = (path: string) => ({ alternates: { languages: { en: base + path, fr: `${base}/fr${path}`, ar: `${base}/ar${path}`, "x-default": base + path } } });
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    ...["/shop/", "/brands/", "/routine/", ...(process.env.ANTHROPIC_API_KEY ? ["/skin-scan/"] : []), "/shade-finder/", "/services/", "/club/", "/gift-cards/", "/superprice/"].map((u) => ({ url: base + u, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...tax.categories.filter((c) => nav.categories.has(c.slug)).map((c) => ({ url: `${base}/shop/${c.slug}/`, changeFrequency: "daily" as const, priority: 0.8 })),
    ...cols.items.filter((c) => !c.hidden && nav.collections.has(c.key.toLowerCase())).map((c) => ({ url: `${base}/collections/${c.key}/`, changeFrequency: "daily" as const, priority: 0.7 })),
    ...brands.map((b) => ({ url: `${base}${brandHref(b)}`, changeFrequency: "weekly" as const, priority: 0.6 })),
    // Only pages that show something real: our own pages, and brand/range pages with products on sale.
    // Our own info pages only (checking every brand/range page against the catalogue made the sitemap time out).
    ...Object.keys(settings.pages).filter((k) => !foreignPage(k) && ["delivery", "payment", "rewards", "about", "privacy", "contact", "return-policy", "privacy-policy", "delivery-terms", "terms-conditions"].includes(k))
      .map((k) => ({ url: `${base}/pages/${k}/`, changeFrequency: "monthly" as const, priority: 0.3 })),
    { url: `${base}/pages/subscription-terms/`, changeFrequency: "monthly" as const, priority: 0.3 },
    // Buying guides and the FAQ: the pages AI assistants and "how to choose" searches land on.
    { url: `${base}/faq/`, changeFrequency: "monthly" as const, priority: 0.6 },
    { url: `${base}/guides/`, changeFrequency: "weekly" as const, priority: 0.7 },
    ...GUIDES.map((g) => ({ url: `${base}/guides/${g.slug}/`, lastModified: new Date(g.updated), changeFrequency: "weekly" as const, priority: 0.7 })),
    ...[...products].map(([slug, { d, img }]) => ({ url: `${base}/products/${slug}/`, lastModified: d, changeFrequency: "weekly" as const, priority: 0.6, ...(img ? { images: [img] } : {}) })),
  ];
  // Addresses are written into XML: a raw "&" (e.g. a "Baby-&-Mom" collection) or space breaks the whole file for Google.
  const safe = (u: string) => { const [p, q] = u.split("?"); const esc = (x: string) => x.replace(/'/g, "%27").replace(/ /g, "%20"); return esc(p.replace(/&/g, "%26")) + (q !== undefined ? `?${esc(q.replace(/&/g, "&amp;"))}` : ""); };
  return entries.map((e) => { const url = safe(e.url); return { ...e, url, ...alt(url.slice(base.length)) }; });
}
