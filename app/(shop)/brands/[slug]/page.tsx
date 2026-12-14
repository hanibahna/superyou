import { fullName } from "@/lib/data/catalog";
import { getLang } from "@/lib/i18n-server";
import { translateDeep, translateMany } from "@/lib/translate";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canonical, siteUrl } from "@/lib/seo";
import { getTaxonomy } from "@/lib/catalog";
import { liveCards, queryShop, type CardItem } from "@/lib/listing";
import { parseQuery, videosFor, type SP } from "@/lib/shop-query";
import { sectionFor } from "@/lib/extras";
import { listingTips } from "@/lib/tips";
import { shopFaq } from "@/lib/faq";
import { getSettings } from "@/lib/site-store";
import { BRAND_INFO, brandCountry, brandSlug } from "@/lib/brand-pages";
import { ShopView } from "../../shop/ShopView";

// One page per brand (/brands/cerave/): the address Google and AI assistants show for "CeraVe Lebanon".
// The products are the same listing as the shop (with every filter except Brand), plus a short factual
// intro and answers to the questions people ask before buying the brand here.

type Brand = { name: string; slug: string; items: CardItem[] };

async function findBrand(slug: string): Promise<Brand | null> {
  const cards = await liveCards();
  const byName = new Map<string, CardItem[]>();
  for (const c of cards) if (c.brand && brandSlug(c.brand) === slug) (byName.get(c.brand) ?? byName.set(c.brand, []).get(c.brand)!).push(c);
  if (!byName.size) return null;
  const [name, items] = [...byName].sort((a, b) => b[1].length - a[1].length)[0];
  return { name, slug, items };
}

const money = (n: number) => `$${n % 1 ? n.toFixed(2) : n}`;

/** Facts about this brand in our shop, worked out from the live catalogue (so they're always true). */
async function brandFacts(b: Brand) {
  const tax = await getTaxonomy();
  const live = b.items.filter((p) => p.inStock);
  const pool = live.length ? live : b.items;
  const prices = pool.map((p) => p.price).filter((p) => p > 0);
  const catCount = new Map<string, number>();
  for (const p of pool) catCount.set(p.category, (catCount.get(p.category) ?? 0) + 1);
  const cats = [...catCount].sort((a, b) => b[1] - a[1]).map(([s]) => tax.categories.find((c) => c.slug === s)?.name).filter((x): x is string => !!x).slice(0, 4);
  // "Popular" only when it's true: products marked as best sellers or with customer reviews.
  const top = pool.filter((p) => p.tags.includes("favorite") || (p.reviewCount ?? 0) > 0).sort((a, b) => Number(b.tags.includes("favorite")) - Number(a.tags.includes("favorite")) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0)).slice(0, 3);
  // On sale now: products with a higher original price, and the biggest saving among them.
  const sale = live.filter((p) => p.compareAt && p.compareAt > p.price);
  const upTo = sale.reduce((m, p) => Math.max(m, Math.floor((1 - p.price / p.compareAt!) * 100)), 0);
  return { onSale: sale.length, upTo, inStock: live.length, total: b.items.length, min: prices.length ? Math.min(...prices) : 0, max: prices.length ? Math.max(...prices) : 0, cats, top };
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

async function content(b: Brand) {
  const [f, s, faq] = await Promise.all([brandFacts(b), getSettings(), shopFaq()]);
  const d = s.delivery;
  const about = BRAND_INFO[b.slug] ?? "";
  const range = f.min && f.max ? (f.min === f.max ? `at ${money(f.min)}` : `from ${money(f.min)} to ${money(f.max)}`) : "";
  const count = f.inStock || f.total;
  const intro = [
    about,
    `SuperYou has ${count} original ${b.name} product${count === 1 ? "" : "s"}${f.inStock ? " in stock" : ""}${f.cats.length ? ` in ${list(f.cats.map((c) => c.toLowerCase()))}` : ""}${range ? `, ${range}` : ""}.`,
    `Every product is sealed and genuine, delivered anywhere in Lebanon with cash on delivery${d.freeThreshold ? `, and delivery is free on orders over ${money(d.freeThreshold)}` : ""}.`,
  ].filter(Boolean).join(" ");
  const pick = (q: string) => faq.find((x) => x.q === q)?.a;
  const qa: { q: string; a: string }[] = [
    { q: `Is ${b.name} at SuperYou original?`, a: `Yes. Every ${b.name} product at SuperYou is original and sealed, from licensed suppliers. We never sell testers, copies or repackaged products.` },
    ...(brandCountry(b.slug) ? [{ q: `What country is ${b.name} from?`, a: `${b.name} is from ${brandCountry(b.slug)}. ${about}` }] : []),
    ...(f.onSale ? [{ q: `Is ${b.name} on sale in Lebanon?`, a: `Yes: ${f.onSale} ${b.name} product${f.onSale === 1 ? " is" : "s are"} on sale at SuperYou right now${f.upTo >= 5 ? `, with up to ${f.upTo}% off` : ""}. Sale prices are shown on each product, and they change, so check the product page.` }] : []),
    { q: `Where can I buy ${b.name} in Lebanon?`, a: `Online at SuperYou (superyoulb.com). We deliver ${b.name} to every area of Lebanon, usually in 2–5 working days, and you pay cash on delivery.` },
    ...(range ? [{ q: `How much does ${b.name} cost in Lebanon?`, a: `At SuperYou, ${b.name} products are priced ${range} (US dollars). Prices are shown on each product page.` }] : []),
    ...(f.top.length ? [{ q: `Which ${b.name} products are popular?`, a: `Popular ${b.name} products at SuperYou include ${list(f.top.map((p) => fullName(p.brand, p.name)))}.` }] : []),
    ...(pick("How much is delivery?") ? [{ q: "How much is delivery?", a: pick("How much is delivery?")! }] : []),
    ...(pick("Can a pharmacist help me choose?") ? [{ q: `Can someone help me choose the right ${b.name} product?`, a: pick("Can a pharmacist help me choose?")! }] : []),
  ];
  return { facts: f, intro, qa, title: `${b.name} in Lebanon` };
}

const isFiltered = (sp: SP) => Object.entries(sp).some(([k, v]) => !["page", "sort"].includes(k) && !k.startsWith("utm_") && v !== undefined && v !== "");

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }): Promise<Metadata> {
  const { slug } = await params;
  const b = await findBrand(slug);
  if (!b) return { title: "Brand not found", robots: { index: false } };
  const { facts: f } = await content(b);
  const count = f.inStock || f.total;
  const desc = `Shop ${count} original ${b.name} products in Lebanon${f.min ? ` from ${money(f.min)}` : ""}. Sealed and genuine, delivered across Lebanon, cash on delivery.`;
  return {
    title: `${b.name} Lebanon – Original ${b.name} Products`,
    description: desc.slice(0, 160),
    ...(await canonical(`/brands/${b.slug}/`)),
    openGraph: { title: `${b.name} in Lebanon – SuperYou`, description: desc.slice(0, 200), url: `${siteUrl()}/brands/${b.slug}/` },
    ...(isFiltered(await searchParams) ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function BrandPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const b = await findBrand(slug);
  if (!b) notFound();
  const base = parseQuery(sp);
  const query = { ...base, brand: [b.name] };
  const [raw, videos, c, lang] = await Promise.all([queryShop(query), videosFor(query), content(b), getLang()]);
  const tax = await translateDeep(await getTaxonomy(), lang, ["name", "description"]);
  const faqTitle = `${b.name}: questions and answers`;
  const loc = await translateMany([c.title, c.intro, faqTitle, "All brands A–Z", ...c.qa.flatMap((x) => [x.q, x.a])], lang);
  const t = (s: string) => loc.get(s) ?? s;
  // The brand is fixed by the address, so the Brand filter is hidden; every other filter works as in the shop.
  const result = { ...raw, facets: await translateDeep(raw.facets, lang, ["name"]), taxonomy: tax, search: { ...raw.search, filters: { ...raw.search.filters, brand: false } } };
  const sec = await sectionFor(query.category);
  const tips = listingTips(result.items, [b.name, query.category]);
  const section = sec ? { ...sec, tips: tips.length ? tips : sec.tips } : null;
  const filtered = isFiltered(sp);
  const site = siteUrl();
  const url = `${site}/brands/${b.slug}/`;
  const ld = [
    { "@context": "https://schema.org", "@type": "CollectionPage", "@id": `${url}#page`, name: `${b.name} in Lebanon`, url, description: c.intro, isPartOf: { "@id": `${site}/#website` },
      about: { "@type": "Brand", name: b.name },
      mainEntity: { "@type": "ItemList", numberOfItems: result.total ?? result.items.length, itemListElement: result.items.slice(0, 24).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/products/${p.slug}/`, name: fullName(p.brand, p.name) })) } },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${site}/` }, { "@type": "ListItem", position: 2, name: "Brands A–Z", item: `${site}/brands/` }, { "@type": "ListItem", position: 3, name: b.name }] },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: c.qa.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
  ];
  return (
    <>
      {!filtered && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
      <ShopView result={result} query={base} videos={videos} base={`/brands/${b.slug}/`} heading={t(c.title)} intro={t(c.intro)} section={section} />
      <section className="container-x pb-12" aria-labelledby="brand-faq">
        <h2 id="brand-faq" className="text-xl font-semibold">{t(faqTitle)}</h2>
        <div className="mt-3 divide-y divide-line rounded-xl border border-line">
          {c.qa.map((x) => (
            <details key={x.q} className="group px-4 py-3">
              <summary className="cursor-pointer list-none font-medium marker:hidden">{t(x.q)}</summary>
              <p className="mt-2 text-sm text-muted">{t(x.a)}</p>
            </details>
          ))}
        </div>
        {c.facts.top.length > 0 && (
          <p className="mt-4 text-sm">
            {c.facts.top.map((p, i) => <span key={p.slug}>{i > 0 && " · "}<Link href={`/products/${p.slug}/`} className="font-semibold underline">{fullName(p.brand, p.name)}</Link></span>)}
          </p>
        )}
        <p className="mt-4 text-sm"><Link href="/brands/" className="font-semibold text-brand-600 hover:underline">{t("All brands A–Z")}</Link></p>
      </section>
    </>
  );
}
