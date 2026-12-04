import { fullName } from "@/lib/data/catalog";
import { getLang } from "@/lib/i18n-server";
import { shopImg } from "@/lib/img-server";
import { translateDeep, translateMany } from "@/lib/translate";
import { notFound } from "next/navigation";
import { queryShop } from "@/lib/listing";
import { canonical } from "@/lib/seo";
import { getCollections } from "@/lib/site-store";
import { sectionFor } from "@/lib/extras";
import { listingTips } from "@/lib/tips";
import { ShopView } from "../../shop/ShopView";
import { parseQuery, videosFor, type SP } from "@/lib/shop-query";

const keyOf = (parts: string[]) => parts.map(decodeURIComponent).join("/");

export async function generateMetadata({ params }: { params: Promise<{ key: string[] }> }) {
  const key = keyOf((await params).key);
  const c = (await getCollections()).items.find((x) => x.key.toLowerCase() === key.toLowerCase());
  const title = c?.title ?? key.split("/").pop()!.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
  return {
    title: `${title} in Lebanon`,
    description: (c?.description || `Shop ${title} at SuperYou: sealed, genuine brand products, pharmacist advice on WhatsApp and delivery across Lebanon.`).slice(0, 160),
    ...(await canonical(`/collections/${key}/`)),
  };
}

// Collection pages keep the same URLs as the menus (/collections/<handle>/).
export default async function CollectionPage({ params, searchParams }: { params: Promise<{ key: string[] }>; searchParams: Promise<SP> }) {
  const key = keyOf((await params).key);
  const query = { ...parseQuery(await searchParams), collection: key };
  const [result, cols, videos] = await Promise.all([queryShop(query), getCollections(), videosFor(query)]);
  const c = cols.items.find((x) => x.key.toLowerCase() === key.toLowerCase());
  // Nothing on sale (e.g. its source or brands are switched off): the page is gone until they're back.
  const filtered = Object.entries(query).some(([k, v]) => !["collection", "page", "sort"].includes(k) && v !== undefined && v !== false && !(Array.isArray(v) && !v.length));
  if (c?.hidden || (result.total === 0 && !filtered)) notFound();
  const title = c?.title ?? key.split("/").pop()!.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
  const lang = await getLang();
  const loc = await translateMany([title, c?.description ?? ""], lang);
  const facets = await translateDeep(result.facets, lang, ["name"]);
  // Structured data for search engines and AI assistants: what this page is, the products on it, and where it sits.
  const site = (await import("@/lib/seo")).siteUrl();
  const parts = key.split("/");
  const crumbs = parts.map((_, i) => ({ name: i === parts.length - 1 ? title : parts[i].replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()), item: `${site}/collections/${parts.slice(0, i + 1).join("/")}/` }));
  const ld = [
    { "@context": "https://schema.org", "@type": "CollectionPage", name: `${title} in Lebanon`, url: `${site}/collections/${key}/`, ...(c?.description ? { description: c.description } : {}), isPartOf: { "@id": `${site}/#website` },
      mainEntity: { "@type": "ItemList", numberOfItems: result.total ?? result.items.length, itemListElement: result.items.slice(0, 24).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/products/${p.slug}/`, name: fullName(p.brand, p.name) })) } },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${site}/` }, { "@type": "ListItem", position: 2, name: "Shop", item: `${site}/shop/` }, ...crumbs.map((x, i) => ({ "@type": "ListItem", position: i + 3, name: x.name, ...(i < crumbs.length - 1 ? { item: x.item } : {}) }))] },
  ];
  const jsonLd = filtered ? null : <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />;
  return <>{jsonLd}<ShopView result={{ ...result, facets }} query={query} videos={videos} base={`/collections/${key}/`} heading={loc.get(title) ?? title} intro={c?.description ? loc.get(c.description) ?? c.description : undefined} banner={shopImg(c?.image) || undefined} section={await sectionFor(query.category).then((sec) => { const tips = listingTips(result.items, [title, query.category]); return sec ? { ...sec, tips: tips.length ? tips : sec.tips } : null; })} /></>;
}
