import { brandHref } from "@/lib/brand-pages";
import Link from "next/link";
import { liveProducts } from "@/lib/pricing";

export async function generateMetadata() {
  return { title: 'Brands A–Z', description: 'All the skincare, make-up, hair, baby and supplement brands at SuperYou, from La Roche-Posay to The Ordinary, delivered across Lebanon.', ...(await (await import("@/lib/seo")).canonical('/brands/')) };
}

export default async function BrandsPage() {
  const { list } = await liveProducts();
  const counts = new Map<string, Set<string>>();
  for (const p of list) (counts.get(p.brand) ?? counts.set(p.brand, new Set()).get(p.brand)!).add(p.slug);
  const brands = [...counts.entries()].map(([name, s]) => ({ name, count: s.size })).filter((b) => b.name).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  const letter = (n: string) => { const c = n.normalize("NFKD")[0].toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; };
  const groups = new Map<string, typeof brands>();
  for (const b of brands) (groups.get(letter(b.name)) ?? groups.set(letter(b.name), []).get(letter(b.name))!).push(b);
  const top = [...brands].sort((a, b) => b.count - a.count).slice(0, 12);
  // Structured data: the brands we carry (each links to its products), and where the page sits.
  const site = (await import("@/lib/seo")).siteUrl();
  const ld = [
    { "@context": "https://schema.org", "@type": "CollectionPage", name: "Brands A–Z at SuperYou", url: `${site}/brands/`, isPartOf: { "@id": `${site}/#website` },
      mainEntity: { "@type": "ItemList", numberOfItems: brands.length, itemListElement: brands.map((x, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "Brand", name: x.name, url: `${site}${brandHref(x.name)}` } })) } },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${site}/` }, { "@type": "ListItem", position: 2, name: "Brands A–Z" }] },
  ];
  const jsonLd = <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />;
  return (
    <div className="container-x py-10">
      {jsonLd}
      <h1 className="text-3xl font-semibold">Brands A–Z</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">{brands.length.toLocaleString("en-US")} skincare, make-up, hair care, baby care and supplement brands, all original and sealed, delivered across Lebanon with cash on delivery. Pick a brand to see everything we have from it.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {top.map((b) => <Link key={b.name} href={brandHref(b.name)} className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:border-ink">{b.name}</Link>)}
      </div>
      <nav className="sticky top-[7.5rem] z-10 mt-8 flex flex-wrap gap-1 bg-white/95 py-2 text-sm font-semibold backdrop-blur">
        {[...groups.keys()].map((l) => <a key={l} href={`#b-${l}`} className="grid h-8 w-8 place-items-center rounded hover:bg-brand-50">{l}</a>)}
      </nav>
      <div className="mt-4 space-y-8">
        {[...groups.entries()].map(([l, list]) => (
          <section key={l} id={`b-${l}`} className="scroll-mt-40">
            <h2 className="mb-3 border-b border-line pb-1 text-2xl font-bold">{l}</h2>
            <ul className="columns-2 gap-6 text-sm sm:columns-3 lg:columns-5">
              {list.map((b) => <li key={b.name} className="break-inside-avoid py-1"><Link href={brandHref(b.name)} className="hover:underline">{b.name}</Link> <span className="text-xs text-muted">{b.count}</span></li>)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
