import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { getCfg } from "@/lib/market";
import { SellForm } from "@/components/market/SellForm";

export const metadata: Metadata = { title: "Sell on SuperYou", robots: { index: false, follow: false } };

// "Sell on SuperYou": what a seller gets, what it costs, and the application form.
export default async function SellPage() {
  if (!MARKET) notFound();
  const cfg = await getCfg();
  const rates = [...new Set(Object.values(cfg.rates))].sort((a, b) => a - b);
  return (
    <div className="container-x py-8 md:py-12">
      <p className="text-sm font-bold uppercase tracking-wider text-brand-600">For pharmacies, beauty stores and brands</p>
      <h1 className="mt-2 max-w-2xl text-3xl font-semibold leading-tight md:text-4xl">Sell on SuperYou. We bring the customers, collect the payment and deliver.</h1>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {[
          ["List in minutes", "Search our catalogue by barcode, set your price and stock, or upload a price list. Photos and descriptions are already there."],
          ["We pick up and deliver", "Pack the order and tap “Ready”. Our driver collects, checks and delivers across Lebanon with the rest of the customer’s basket."],
          ["Paid every week", `We collect cash or card from the customer and pay you by transfer ${cfg.holdDays} days after delivery, with a clear statement.`],
        ].map(([t, b]) => (
          <div key={t} className="rounded-2xl border border-line p-5"><p className="font-semibold">{t}</p><p className="mt-1 text-sm text-muted">{b}</p></div>
        ))}
      </div>
      <div className="mt-6 rounded-2xl bg-brand-50 p-5 text-sm">
        <p className="font-semibold">What it costs</p>
        <p className="mt-1">No monthly fee. A commission of {rates.length > 1 ? `${rates[0]}–${rates[rates.length - 1]}%` : `${rates[0]}%`} on the item price only when you sell (by category), plus ${cfg.orderFee.toFixed(2)} per parcel for pick-up and packing. Delivery is paid by the customer.</p>
        <p className="mt-2 text-muted">Only sealed, genuine products from authorised distributors, with batch and expiry dates. Medicines that need a prescription are not sold.</p>
      </div>
      <h2 className="mt-10 text-xl font-semibold">Apply</h2>
      <p className="text-sm text-muted">We review every application and reply within 2 working days.</p>
      <SellForm />
    </div>
  );
}
