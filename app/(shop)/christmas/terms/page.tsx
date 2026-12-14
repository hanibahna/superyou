import Link from "next/link";
import { getSettings } from "@/lib/site-store";
import { xmasPublic } from "@/lib/xmas-store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Christmas offers: terms and conditions", description: "Terms for the SuperYou Christmas gift hunt codes, the daily bell contest and the MERRYXMAS Christmas card code.", robots: { index: false } };

const fmtDay = (d: string) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");

/** Christmas offers: terms and conditions (linked under every Christmas code). Numbers come from Admin → Christmas mode. */
export default async function ChristmasTermsPage() {
  const [x, s] = await Promise.all([xmasPublic(), getSettings()]);
  const hunt = x.hunt ?? { reward: "samples" as const, percent: 10, minSubtotal: 30, validDays: 14 };
  const samples = hunt.reward === "samples";
  const card = x.card;
  const cardFree = card?.reward === "samples";
  return (
    <div className="container-x max-w-3xl py-10 md:py-14">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">Christmas at SuperYou</p>
      <h1 className="mt-2 text-3xl font-bold md:text-4xl">Christmas offers: terms and conditions</h1>
      <p className="mt-3 text-muted">These terms apply to the Christmas gift hunt codes (they start with XMAS-) and to the Christmas card code{card ? ` ${card.code}` : ""}.</p>

      {(!samples || (card && !cardFree)) && (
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
            {cardFree ? (
              <>
                <li>The code gives <strong>one free Christmas sample for every product you buy</strong> in that order{card.minSubtotal ? `, for orders over $${card.minSubtotal}` : ""} (buy 3 products, get 3 samples). It takes nothing off the prices.</li>
                <li>Our team picks the samples, depending on what we have in stock. Samples are not sold and cannot be exchanged for money.</li>
              </>
            ) : (
              <li>Up to {card.percent}% extra off, on top of our already discounted prices, for orders over ${card.minSubtotal}.</li>
            )}
            {card.endsAt && <li>Valid until {fmtDay(card.endsAt)}.</li>}
            <li>One order per WhatsApp number, and one code per order.</li>
          </ul>
        </>
      )}

      <h2 id="contest" className="mt-8 scroll-mt-24 text-xl font-bold">Daily bell contest</h2>
      <ul className="mt-3 list-disc space-y-1.5 ps-5 text-muted">
        <li>Anyone can play the Christmas show for fun without signing up. To play for the prize, you choose a name for the scoreboard and confirm your email address (or WhatsApp number) with a code we send you.</li>
        <li>Each day until 24 December, everyone in the contest plays the same carol of the day at the same length. You get 3 tries a day; your best score that day counts.</li>
        <li>A score is the number of golden bells you ring. Tries are checked by our server: a try must be started from the contest card, played to the end of the carol, and fit the carol&apos;s rhythm. A try that is stopped or can&apos;t be checked doesn&apos;t count.</li>
        <li>At midnight Beirut time, the day&apos;s highest score wins. If two scores are equal, the one reached first wins. Each person can win once during the whole contest (one email address or WhatsApp number per person); if the top player has already won, the next player wins.</li>
        <li>The prize: the winner picks one product from the ornaments on our show&apos;s tree. We arrange delivery with the winner by phone, WhatsApp or email. The prize can&apos;t be exchanged for cash.</li>
        <li>The scoreboard shows only the name you chose; your number is never shown. We use it to confirm it&apos;s you and to contact you if you win. Names that are rude or misleading are removed.</li>
        <li>SuperYou staff and their families can play for fun but can&apos;t win. We may cancel scores that look automated or unfair.</li>
        <li>The contest is run by SuperYou only. Apple, Google, Meta and WhatsApp are not sponsors and are not involved in any way with this contest.</li>
      </ul>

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
