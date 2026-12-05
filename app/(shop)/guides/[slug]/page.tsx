import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ProductCard";
import { GUIDES, guideBySlug } from "@/lib/guides";
import { JsonLd, tr } from "@/lib/guide-render";
import { getLang } from "@/lib/i18n-server";
import { queryShop } from "@/lib/listing";
import { canonical, siteUrl } from "@/lib/seo";
import { fullName } from "@/lib/data/catalog";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const g = guideBySlug((await params).slug);
  if (!g) return {};
  const lang = await getLang();
  const t = await tr(lang, [g.title, g.description]);
  return { title: `${t(g.title)} | Lebanon`, description: t(g.description), ...(await canonical(`/guides/${g.slug}/`)), openGraph: { type: "article", title: t(g.title), description: t(g.description) } };
}

// A buying guide: how to choose, a simple routine, live in-stock picks and a short FAQ, with Article,
// ItemList, FAQPage and breadcrumb data for search engines and AI assistants.
export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guideBySlug((await params).slug);
  if (!g) notFound();
  const [lang, res] = await Promise.all([getLang(), queryShop({ ...g.query, instock: true, sort: "featured", perPage: 12 })]);
  const picks = res.items.slice(0, 12);
  const t = await tr(lang, [g.title, g.intro, g.description, ...g.choose, ...(g.routine ?? []), ...g.faq.flatMap((f) => [f.q, f.a]),
    "Buying guides", "How to choose", "A simple routine", "Our picks, in stock now", "Questions", "See all", "Updated", "Not sure what to pick? Ask us, or try SuperScan, our free skin analysis.", "This guide is general beauty advice, not medical advice.", ...GUIDES.map((x) => x.short)]);
  const site = siteUrl();
  const url = `${site}/guides/${g.slug}/`;
  const ld = [
    { "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.description, url, inLanguage: lang, dateModified: g.updated, datePublished: "2026-12-05",
      author: { "@type": "Organization", name: "SuperYou", url: site }, publisher: { "@id": `${site}/#store` }, mainEntityOfPage: url, about: g.short },
    { "@context": "https://schema.org", "@type": "ItemList", name: `${g.short}: picks at SuperYou`, itemListElement: picks.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/products/${p.slug}/`, name: fullName(p.brand, p.name) })) },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: g.faq.map((f) => ({ "@type": "Question", name: t(f.q), acceptedAnswer: { "@type": "Answer", text: t(f.a) } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${site}/` }, { "@type": "ListItem", position: 2, name: "Buying guides", item: `${site}/guides/` }, { "@type": "ListItem", position: 3, name: g.title }] },
  ];
  return (
    <article className="container-x py-8 md:py-12">
      <JsonLd data={ld} />
      <nav aria-label="Breadcrumb" className="text-xs text-muted"><Link href="/" className="hover:underline">SuperYou</Link> › <Link href="/guides/" className="hover:underline">{t("Buying guides")}</Link></nav>
      <header className="mt-3 max-w-3xl">
        <h1 className="font-serif text-3xl font-semibold leading-tight md:text-5xl">{t(g.title)}</h1>
        <p className="mt-4 text-lg text-ink/80">{t(g.intro)}</p>
        <p className="mt-2 text-xs text-muted">{t("Updated")} {new Date(g.updated).toLocaleDateString(lang === "ar" ? "ar-LB" : lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
      </header>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-line p-5 md:p-6">
          <h2 className="text-xl font-semibold">{t("How to choose")}</h2>
          <ul className="mt-3 list-disc space-y-2 ps-5 text-ink/85">{g.choose.map((c) => <li key={c}>{t(c)}</li>)}</ul>
        </section>
        {g.routine && (
          <section className="rounded-2xl border border-line p-5 md:p-6">
            <h2 className="text-xl font-semibold">{t("A simple routine")}</h2>
            <ol className="mt-3 list-decimal space-y-2 ps-5 text-ink/85">{g.routine.map((c) => <li key={c}>{t(c)}</li>)}</ol>
          </section>
        )}
      </div>
      {picks.length > 0 && (
        <section className="mt-10">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-2xl font-semibold">{t("Our picks, in stock now")}</h2>
            <Link href={g.shopHref} className="text-sm font-semibold underline">{t("See all")} ({res.total})</Link>
          </div>
          <div className="pgrid mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{picks.map((p) => <ProductCard key={p.slug} product={p} />)}</div>
        </section>
      )}
      <section className="mt-10 max-w-3xl">
        <h2 className="text-2xl font-semibold">{t("Questions")}</h2>
        <div className="mt-3 divide-y divide-line rounded-2xl border border-line">
          {g.faq.map((f) => (
            <details key={f.q} className="group p-4 md:p-5" open>
              <summary className="cursor-pointer list-none font-semibold">{t(f.q)}</summary>
              <p className="mt-2 text-ink/80">{t(f.a)}</p>
            </details>
          ))}
        </div>
        <p className="mt-6 text-sm text-ink/80">{t("Not sure what to pick? Ask us, or try SuperScan, our free skin analysis.")} <Link href="/skin-scan/" className="font-semibold underline">SuperScan</Link></p>
        <p className="mt-2 text-xs text-muted">{t("This guide is general beauty advice, not medical advice.")}</p>
      </section>
      <nav className="mt-12 border-t border-line pt-6">
        <p className="text-sm font-semibold">{t("Buying guides")}</p>
        <ul className="mt-2 flex flex-wrap gap-2">{GUIDES.filter((x) => x.slug !== g.slug).map((x) => <li key={x.slug}><Link href={`/guides/${x.slug}/`} className="inline-block rounded-full border border-line px-3 py-1.5 text-sm hover:bg-black/5">{t(x.short)}</Link></li>)}</ul>
      </nav>
    </article>
  );
}
