import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { getCfg } from "@/lib/market";
import { SellerSignup } from "@/components/market/SellerSignup";
import Link from "next/link";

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
      <div className="mt-10 grid gap-8 md:grid-cols-[1fr_420px] md:items-start">
        <div>
          <h2 className="text-xl font-semibold">How it works</h2>
          <ol className="mt-3 space-y-3 text-sm">
            {[
              ["Create your account", "Business name, email and a password. Free, no monthly fee."],
              ["Set up in Seller Central", "Company details, pick-up address, how we pay you, and your licence or register."],
              ["Add your products", "Find them in our catalogue by barcode or name, or upload your price list. You can do this while we review."],
              ["We review and you go live", "Usually within 2 working days. Your offers then show on the product pages."],
              ["Sell, pack, get paid", "Orders appear in Seller Central. Pack, print the label, tap Ready. We pay every Monday."],
            ].map(([t, b], i) => (
              <li key={t} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#232f3e] text-xs font-bold text-white">{i + 1}</span><span><b>{t}</b><br /><span className="text-muted">{b}</span></span></li>
            ))}
          </ol>
          <p className="mt-6 text-sm">Already have an account? <Link href="/seller/login/" className="font-semibold text-[#007185] hover:underline">Sign in to Seller Central</Link></p>
        </div>
        <SellerSignup />
      </div>
    </div>
  );
}
