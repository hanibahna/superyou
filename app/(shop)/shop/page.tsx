import { brandHref } from "@/lib/brand-pages";
import { fullName } from "@/lib/data/catalog";
import { getLang } from "@/lib/i18n-server";
import { translateDeep, translateMany } from "@/lib/translate";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { canonical } from "@/lib/seo";
import { getTaxonomy } from "@/lib/catalog";
import { queryShop } from "@/lib/listing";
import { redirectFor } from "@/lib/search";
import { getSearchSettings } from "@/lib/site-store";
import { parseQuery, videosFor, type SP } from "@/lib/shop-query";
import { sectionFor } from "@/lib/extras";
import { listingTips } from "@/lib/tips";
import { ShopView } from "./ShopView";
import Link from "next/link";
import { CATEGORY_FAQ, CONCERN_FAQ } from "@/lib/listing-faq";
import { getSettings } from "@/lib/site-store";

// Category, brand and concern listings get their own title, description and canonical address;
// searches and filter combinations are kept out of Google's index.
export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const q = parseQuery(await searchParams);
  const tax = await getTaxonomy();
  const cat = tax.categories.find((c) => c.slug === q.category);
  const qb = q.brand ?? [], qc = q.concern ?? [];
  const brand = qb.length === 1 ? qb[0] : "";
  const concern = qc.length === 1 ? tax.concerns.find((c) => c.slug === qc[0]) : undefined;
  const filters = qc.length + qb.length + (q.category ? 1 : 0);
  const name = [brand, concern?.name, cat?.name].filter(Boolean).join(" ") || (q.sale ? "Offers" : "All products");
  const path = brand && filters === 1 ? brandHref(brand) : cat && filters === 1 ? `/shop/${cat.slug}/` : concern && filters === 1 ? `/shop/?concern=${concern.slug}` : "/shop/";
  return {
    title: q.q ? `Search: ${q.q}` : `${name} in Lebanon`,
    description: (cat?.description || `Shop ${name} at SuperYou: sealed, genuine brand products, pharmacist advice on WhatsApp and delivery across Lebanon.`).slice(0, 160),
    ...(await canonical(path)),
    ...(q.q || filters > 1 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<SP> }) {
  const query = parseQuery(await searchParams);
  if (query.q) {
    const to = redirectFor(query.q, await getSearchSettings());
    if (to) redirect(to);
    // A product code or barcode typed in full: open that exact variant (shade, colour or size).
    const ql = query.q.trim().toLowerCase();
    if (ql.length >= 5) {
      const hit = (await (await import("@/lib/pricing")).liveProducts()).list.find((p) => p.sku?.toLowerCase() === ql || (p as { barcode?: string }).barcode === query.q!.trim());
      if (hit) redirect(`/products/${hit.slug}/?v=${encodeURIComponent(hit.id)}`);
    }
  }
  // Brands and categories switched off in Catalog visibility have no page.
  const vis = await (await import("@/lib/site-store")).getVisibility();
  const off = (a: string[], v?: string) => !!v && a.some((x) => x.toLowerCase() === v.toLowerCase());
  if (off(vis.hiddenCategories, query.category) || (query.brand?.length === 1 && off(vis.hiddenBrands, query.brand[0]))) (await import("next/navigation")).notFound();
  const lang = await getLang();
  const [raw, videos, tax] = await Promise.all([queryShop(query), videosFor(query), getTaxonomy().then((t) => translateDeep(t, lang, ["name", "description"]))]);
  const result = { ...raw, facets: await translateDeep(raw.facets, lang, ["name"]), taxonomy: tax };
  const category = tax.categories.find((c) => c.slug === query.category);
  const concern = query.concern?.length === 1 ? tax.concerns.find((c) => c.slug === query.concern![0]) : undefined;
  const base = await sectionFor(query.category, concern?.group);
  // Tips follow the filters: each selected concern, then the category, then Men / Women.
  const picked = (query.concern ?? []).flatMap((s) => [s, tax.concerns.find((c) => c.slug === s)?.name]);
  const tips = listingTips(result.items, [...picked, query.category, tax.categories.find((c) => c.slug === query.category)?.name, query.for === "men" ? "men" : undefined, query.q]);
  const section = base ? { ...base, tips: tips.length ? tips : base.tips } : null;
  // Structured data for search engines and AI assistants: the products on this list, and where it sits.
  const site = (await import("@/lib/seo")).siteUrl();
  const label = [query.brand?.length === 1 ? query.brand[0] : "", concern?.name, category?.name].filter(Boolean).join(" ") || "All products";
  // Questions and answers on a plain category or concern page (one filter, no search).
  const nFilters = (query.concern?.length ?? 0) + (query.brand?.length ?? 0) + (query.category ? 1 : 0);
  const faqSet = !query.q && nFilters === 1 ? (query.category ? CATEGORY_FAQ[query.category] : concern ? CONCERN_FAQ[concern.slug] : undefined) : undefined;
  const fd = faqSet ? (await getSettings()).delivery : null;
  const faqQa = faqSet ? [...faqSet.qa, { q: "How much is delivery in Lebanon?", a: `Delivery anywhere in Lebanon usually takes 2–5 working days and costs $${fd!.fee}${fd!.freeThreshold ? `, free on orders over $${fd!.freeThreshold}` : ""}. You pay cash on delivery.` }] : [];
  const faqLoc = faqSet ? await translateMany([faqSet.title, ...faqQa.flatMap((x) => [x.q, x.a])], lang) : new Map<string, string>();
  const ft = (x: string) => faqLoc.get(x) ?? x;
  const ld = [
    ...(faqSet ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqQa.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) }] : []),
    { "@context": "https://schema.org", "@type": "ItemList", name: `${label} at SuperYou`, numberOfItems: result.total ?? result.items.length, itemListElement: result.items.slice(0, 24).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/products/${p.slug}/`, name: `${fullName(p.brand, p.name)}` })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${site}/` }, { "@type": "ListItem", position: 2, name: "Shop", item: `${site}/shop/` }, ...(label !== "All products" ? [{ "@type": "ListItem", position: 3, name: label }] : [])] },
  ];
  return (
    <>
      {!query.q && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
      <ShopView result={result} query={query} videos={videos} category={category} section={section} />
      {faqSet && (
        <section className="container-x pb-12" aria-labelledby="listing-faq">
          <h2 id="listing-faq" className="text-xl font-semibold">{ft(faqSet.title)}</h2>
          <div className="mt-3 divide-y divide-line rounded-xl border border-line">
            {faqQa.map((x) => (
              <details key={x.q} className="group px-4 py-3">
                <summary className="cursor-pointer list-none font-medium marker:hidden">{ft(x.q)}</summary>
                <p className="mt-2 text-sm text-muted">{ft(x.a)}</p>
              </details>
            ))}
          </div>
          <p className="mt-4 text-sm"><Link href="/guides/" className="font-semibold text-brand-600 hover:underline">{ft("Buying guides")}</Link></p>
        </section>
      )}
    </>
  );
}
