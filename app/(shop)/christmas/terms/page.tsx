import Link from "next/link";
import { getSettings } from "@/lib/site-store";
import { xmasPublic } from "@/lib/xmas-store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Christmas offers: terms and conditions", description: "Terms for the SuperYou Christmas gift hunt codes and the MERRYXMAS Christmas card code.", robots: { index: false } };

const fmtDay = (d: string) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");

/** Christmas offers: terms and conditions (linked under every Christmas code). Numbers come from Admin → Christmas mode. */
export default async function ChristmasTermsPage() {
  const [x, s] = await Promise.all([xmasPublic(), getSettings()]);
  const hunt = x.hunt ?? { reward: "samples" as const, percent: 10, minSubtotal: 30, validDays: 14 };
  const samples = hunt.reward === "samples";
  const card = x.card;
  return (
    <div className="container-x max-w-3xl py-10 md:py-14">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Christmas at SuperYou</p>
      <h1 className="mt-2 text-3xl font-bold md:text-4xl">Christmas offers: terms and conditions</h1>
      <p className="mt-3 text-muted">These terms apply to the Christmas gift hunt codes (they start with XMAS-) and to the Christmas card code{card ? ` ${card.code}` : ""}.</p>

      {(!samples || card) && (
        <>
      <h2 className="mt-8 text-xl font-bold">How the discount works</h2>
      <ul className="mt-3 list-disc space-y-2 ps-5">
        <li>{samples ? <>The Christmas card code takes</> : <>The codes take</>} <strong>up to {samples ? card?.percent ?? hunt.percent : hunt.percent}% extra</strong> off each item, on top of our already discounted prices (sale prices).</li>
        <li>Every product has a minimum price that we cannot go below. If an item is already close to its minimum price (for example, it is already on sale), the code takes less off that item, or nothing. Your bag shows exactly how much the code takes off before you order.</li>
        <li>Items with a SuperPrice are already at our best price, so codes don&apos;t take anything off them.</li>
        <li>The code is taken off the products, not the delivery fee.</li>
      </ul>
        </>
      )}

      <h2 className="mt-8 text-xl font-bold">Christmas gift hunt codes (XMAS-…)</h2>
      <ul className="mt-3 list-disc space-y-2 ps-5">
        <li>Find all the hidden gifts on our website to unwrap your code.</li>
        {samples ? (
          <>
            <li>The code gives <strong>one free sample for every product you buy</strong> in that order (buy 3 products, get 3 samples). It takes nothing off the prices.</li>
            <li>Our team picks the samples, depending on what we have in stock. Samples are not sold and cannot be exchanged for money.</li>
          </>
        ) : (
          <li>For orders over ${hunt.minSubtotal} (product total, after any sale prices).</li>
        )}
        <li>We send your code to the WhatsApp number you enter. One code per person (per WhatsApp number).</li>
        <li>The code works for one order, placed with the WhatsApp number we sent it to.</li>
        <li>Valid for {hunt.validDays} days from when you unwrap it. The date is shown next to your code.</li>
      </ul>

      {card && (
        <>
          <h2 className="mt-8 text-xl font-bold">Christmas card code ({card.code})</h2>
          <ul className="mt-3 list-disc space-y-2 ps-5">
            <li>Up to {card.percent}% extra off, on top of our already discounted prices, for orders over ${card.minSubtotal}.</li>
            {card.endsAt && <li>Valid until {fmtDay(card.endsAt)}.</li>}
            <li>One order per WhatsApp number, and one code per order.</li>
          </ul>
        </>
      )}

      <h2 className="mt-8 text-xl font-bold">General</h2>
      <ul className="mt-3 list-disc space-y-2 ps-5">
        <li>Codes have no cash value and can&apos;t be exchanged for money or gift cards.</li>
        <li>If you return an item, the refund is what you paid for it after the discount.</li>
        <li>We may end or change these offers at any time. Orders already placed keep the discount shown at checkout.</li>
        <li>Questions? Contact us on WhatsApp{s.store.phone ? ` at ${s.store.phone}` : ""} and we&apos;ll help.</li>
      </ul>

      <p className="mt-10"><Link href="/christmas/" className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white">Back to Christmas at SuperYou</Link></p>
    </div>
  );
}
