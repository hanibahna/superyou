import Link from "next/link";
import { shopFaq } from "@/lib/faq";
import { GUIDES } from "@/lib/guides";
import { JsonLd, tr } from "@/lib/guide-render";
import { getLang } from "@/lib/i18n-server";
import { canonical, siteUrl } from "@/lib/seo";

const TITLE = "Frequently asked questions";
const DESC = "Delivery across Lebanon, fees, cash on delivery, returns, original products and more: answers to the questions SuperYou shoppers ask most.";

export async function generateMetadata() {
  const t = await tr(await getLang(), [TITLE, DESC]);
  return { title: t(TITLE), description: t(DESC), ...(await canonical("/faq/")) };
}

// Shopper FAQ built from the live settings, with FAQPage data for search engines and AI assistants.
export default async function FaqPage() {
  const [lang, faq] = await Promise.all([getLang(), shopFaq()]);
  const t = await tr(lang, [TITLE, DESC, ...faq.flatMap((f) => [f.q, f.a]), "Buying guides", "Still have a question?", "Contact us", "Delivery", "Return policy", "Payment"]);
  const site = siteUrl();
  const ld = [
    { "@context": "https://schema.org", "@type": "FAQPage", url: `${site}/faq/`, mainEntity: faq.map((f) => ({ "@type": "Question", name: t(f.q), acceptedAnswer: { "@type": "Answer", text: t(f.a) } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${site}/` }, { "@type": "ListItem", position: 2, name: TITLE }] },
  ];
  return (
    <div className="container-x max-w-3xl py-8 md:py-12">
      <JsonLd data={ld} />
      <h1 className="font-serif text-3xl font-semibold md:text-5xl">{t(TITLE)}</h1>
      <p className="mt-3 text-lg text-ink/80">{t(DESC)}</p>
      <div className="mt-8 divide-y divide-line rounded-2xl border border-line">
        {faq.map((f) => (
          <details key={f.q} className="p-4 md:p-5" open>
            <summary className="cursor-pointer list-none text-lg font-semibold">{t(f.q)}</summary>
            <p className="mt-2 text-ink/80">{t(f.a)}</p>
          </details>
        ))}
      </div>
      <p className="mt-8 text-sm">
        {t("Still have a question?")} <Link href="/pages/contact/" className="font-semibold underline">{t("Contact us")}</Link> · <Link href="/pages/delivery/" className="underline">{t("Delivery")}</Link> · <Link href="/pages/return-policy/" className="underline">{t("Return policy")}</Link> · <Link href="/pages/payment/" className="underline">{t("Payment")}</Link>
      </p>
      <p className="mt-6 text-sm font-semibold">{t("Buying guides")}</p>
      <ul className="mt-2 flex flex-wrap gap-2">{GUIDES.map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}/`} className="inline-block rounded-full border border-line px-3 py-1.5 text-sm hover:bg-black/5">{g.short}</Link></li>)}</ul>
    </div>
  );
}
