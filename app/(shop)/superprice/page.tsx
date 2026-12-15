import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n-server";
import { getGrowth } from "@/lib/growth-store";
import { SUPPLIER_DOMAINS } from "@/lib/growth";
import { shopCode } from "@/lib/shop-codes";

export async function generateMetadata() {
  return {
    title: "SuperPrice: prices checked every night",
    description: "Every night SuperYou compares its prices with other online shops in Lebanon. When a shop sells the same product for less, we lower ours to match it.",
    ...(await (await import("@/lib/seo")).canonical("/superprice/")),
  };
}

// Explains the price guarantee in plain words. Every number comes from Admin › Pricing › SuperPrice,
// so the page never promises more than the nightly check does. Shops are counted, never named.
export default async function SuperPricePage() {
  const tx = await getT();
  const pm = (await getGrowth()).priceMatch;
  if (!pm.enabled) notFound();
  const shops = new Set(
    pm.sites
      .filter((s) => s.enabled && !SUPPLIER_DOMAINS.includes(s.domain.toLowerCase().replace(/^www\./, "")))
      .map((s) => shopCode(s.label)),
  ).size;
  const steps = [
    [tx("Every night"), tx(`We check the prices of the same products at ${shops} other online shops in Lebanon.`)],
    [tx("Same product only"), tx("Products are matched by barcode, or by the same brand, name and size. Sets, minis, refills and travel sizes are not compared with full sizes.")],
    [tx("Cheaper there?"), tx(pm.beatPct > 0 ? `We lower our price to match it, or go up to ${pm.beatPct}% below it. It shows on the product page and at checkout, with no code to enter.` : "We lower our price to match it. It shows on the product page and at checkout, with no code to enter.")],
    ...(pm.gift.points || pm.gift.samples ? [[tx("Found it cheaper yourself?"), tx(`Paste the other shop's link on our product page. We check it right away, match their price and add a gift: ${[pm.gift.points ? `${pm.gift.points} SuperYou Club points` : "", pm.gift.samples ? `a free pack of ${pm.gift.samples} samples` : ""].filter(Boolean).join(" and ")}. Your code arrives on WhatsApp and works for 48 hours.`)]] : []),
    [tx("Price goes back up"), tx("When the other shop raises its price again, ours returns to normal the next morning.")],
  ];
  const limits = [
    tx("Prices are checked once a day, so a change made during the day shows the next morning."),
    tx("We can't match every price: there's a limit to how far we lower a price. When we can't match a shop, the SuperPrice box doesn't show on that product."),
    pm.maxUnits > 0 ? tx(`The SuperPrice applies to up to ${pm.maxUnits} units of a product per order; any extra units are at our regular price.`) : null,
    tx("Only shops that sell online in Lebanon and show their prices publicly are compared. Shop names are shown as short codes."),
  ].filter(Boolean) as string[];
  return (
    <div>
      <section className="bg-ink py-16 text-center text-white">
        <p className="text-xs uppercase tracking-[0.4em] text-white/60">{tx("SuperPrice")}</p>
        <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-black md:text-6xl">{tx("Prices checked every night")}</h1>
        <p className="mx-auto mt-4 max-w-xl text-white/70">
          {tx(`Every night we compare our prices with ${shops} online shops in Lebanon. When one of them sells the same product for less, we lower ours to match it.`)}
        </p>
      </section>
      <section className="container-x py-12">
        <h2 className="text-2xl font-bold">{tx("How it works")}</h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {steps.map(([t, d], i) => (
            <li key={t} className="rounded-2xl border border-line p-5">
              <p className="text-xs font-bold text-[#9b2c50]">{i + 1}</p>
              <p className="mt-1 font-bold">{t}</p>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="container-x pb-12">
        <div className="rounded-2xl border border-[#f3c4d2] bg-gradient-to-r from-[#fff5f8] to-white p-5">
          <p className="font-bold">{tx("Where to see it")}</p>
          <p className="mt-1 text-sm text-muted">{tx("Open any product: the SuperPrice box lists the shops we checked, their price and ours. Products with a lowered price carry a SuperPrice label.")}</p>
        </div>
      </section>
      <section className="container-x pb-16">
        <h2 className="text-2xl font-bold">{tx("Good to know")}</h2>
        <ul className="mt-4 space-y-2 text-sm text-muted">
          {limits.map((l) => <li key={l}>• {l}</li>)}
        </ul>
        <Link href="/shop/" className="mt-8 inline-flex rounded-full bg-ink px-6 py-3 text-sm font-semibold text-white">{tx("Shop now")}</Link>
      </section>
    </div>
  );
}
