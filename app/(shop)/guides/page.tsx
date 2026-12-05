import Link from "next/link";
import { GUIDES } from "@/lib/guides";
import { JsonLd, tr } from "@/lib/guide-render";
import { getLang } from "@/lib/i18n-server";
import { canonical, siteUrl } from "@/lib/seo";

const TITLE = "Beauty buying guides";
const DESC = "Short, practical guides to choosing sunscreen and skin and hair care in Lebanon, with original products in stock.";

export async function generateMetadata() {
  const t = await tr(await getLang(), [TITLE, DESC]);
  return { title: t(TITLE), description: t(DESC), ...(await canonical("/guides/")) };
}

// All buying guides, with an ItemList for search engines and AI assistants.
export default async function GuidesIndex() {
  const lang = await getLang();
  const t = await tr(lang, [TITLE, DESC, ...GUIDES.flatMap((g) => [g.title, g.intro]), "Read the guide"]);
  const site = siteUrl();
  const ld = [
    { "@context": "https://schema.org", "@type": "CollectionPage", name: TITLE, description: DESC, url: `${site}/guides/`, isPartOf: { "@id": `${site}/#website` },
      mainEntity: { "@type": "ItemList", itemListElement: GUIDES.map((g, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/guides/${g.slug}/`, name: g.title })) } },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${site}/` }, { "@type": "ListItem", position: 2, name: TITLE }] },
  ];
  return (
    <div className="container-x py-8 md:py-12">
      <JsonLd data={ld} />
      <h1 className="font-serif text-3xl font-semibold md:text-5xl">{t(TITLE)}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink/80">{t(DESC)}</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {GUIDES.map((g) => (
          <li key={g.slug}>
            <Link href={`/guides/${g.slug}/`} className="flex h-full flex-col rounded-2xl border border-line p-5 transition hover:-translate-y-0.5 hover:shadow-md">
              <h2 className="text-lg font-semibold leading-snug">{t(g.title)}</h2>
              <p className="mt-2 line-clamp-3 flex-1 text-sm text-ink/75">{t(g.intro)}</p>
              <span className="mt-3 text-sm font-semibold underline">{t("Read the guide")} →</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
