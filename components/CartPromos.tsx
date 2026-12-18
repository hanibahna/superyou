"use client";

import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/format";
import { useSettings, useT } from "@/lib/site-context";
import { useShop } from "@/lib/store";
import { GiftIcon } from "./Icons";
import { ProductImage } from "./ProductImage";

/** Free-gift tiers: progress towards each one, then a choice of gifts once unlocked. */
export function GiftPicker({ compact = false }: { compact?: boolean }) {
  const tx = useT();
  const { quote, giftPicks, toggleGift } = useShop();
  const tiers = quote?.gifts ?? [];
  if (!tiers.length) return null;
  return (
    <div className="space-y-3">
      {tiers.map((t) => {
        const chosen = giftPicks[t.id] ?? [];
        if (!t.unlocked)
          return t.showProgress ? (
            <div key={t.id} className="rounded-lg border border-dashed border-brand-500/40 bg-brand-50/60 px-3 py-2 text-sm">
              <p className="flex items-center gap-2">
                <span aria-hidden>🔒</span>
                <span>Spend <b>{money(t.remaining)}</b> {tx("more to unlock")} <b>{t.name}</b></span>
              </p>
              {t.options.length > 0 && (
                <div className="mt-2 flex gap-1.5 overflow-hidden" aria-hidden>
                  {t.options.slice(0, compact ? 5 : 7).map((o) => <ProductImage key={o.id} product={o} width={80} className="h-10 w-10 shrink-0 rounded opacity-60 grayscale-[40%]" />)}
                  {t.options.length > (compact ? 5 : 7) && <span className="grid h-10 w-10 shrink-0 place-items-center rounded bg-white text-xs text-muted">+{t.options.length - (compact ? 5 : 7)}</span>}
                </div>
              )}
            </div>
          ) : null;
        return (
          <div key={t.id} className="rounded-xl border border-brand-500/40 bg-brand-50 p-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-brand-700">
              <GiftIcon width={18} height={18} /> {t.name} unlocked!
              <span className="ml-auto text-xs font-normal text-muted">{tx("Choose")} {t.pick} · {chosen.length}/{t.pick}</span>
            </p>
            <div className={`mt-2 grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-4"}`}>
              {t.options.map((o) => {
                const on = chosen.includes(o.id);
                return (
                  <button
                    key={o.id}
                    onClick={() => toggleGift(t.id, o.id, t.pick)}
                    disabled={!o.inStock}
                    className={`rounded-lg border bg-white p-1.5 text-left text-xs leading-tight transition disabled:opacity-40 ${on ? "border-brand-500 ring-2 ring-brand-500" : "border-line hover:border-brand-500"}`}
                  >
                    <ProductImage product={o} width={160} className="aspect-square w-full rounded" />
                    <span className="mt-1 line-clamp-2 block">{o.name}</span>
                    <span className="font-semibold text-brand-700">{on ? tx("✓ Selected") : tx("Free")}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** When a code is applied: what the shopper saves, how the code sits on top of our other offers, and the freebies. */
export function SavingsPopup({ onClose }: { onClose: () => void }) {
  const tx = useT();
  const { code, quote, lines } = useShop();
  if (!quote) return null;
  const qty = new Map(lines.map((l) => [l.productId, l.qty]));
  const live = quote.lines.filter((l) => l.available);
  const normal = live.reduce((s, l) => s + Math.max(l.compareAt ?? 0, l.matchWas ?? 0, l.price) * (qty.get(l.productId) ?? 0), 0);
  const offers = Math.max(0, normal - quote.subtotal);
  const mine = quote.discounts.filter((d) => d.code && d.code.toLowerCase() === code.toLowerCase());
  const others = quote.discounts.filter((d) => !(d.code && d.code.toLowerCase() === code.toLowerCase()) && d.amount > 0);
  const codeOff = mine.reduce((s, d) => s + d.amount, 0);
  const total = offers + quote.discountTotal;
  const xmas = /^(XMAS-|MERRYXMAS$)/i.test(code);
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={tx("Your savings")}>
      <div className="absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white text-ink shadow-2xl">
        <div className="p-6 text-center text-white" style={{ background: xmas ? "radial-gradient(120% 90% at 50% 0%,#2c5d47 0%,#173d2f 55%,#0c2219 100%)" : "var(--color-ink)" }}>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#e8c06a]">{tx("Code")} {code} {tx("applied")}</p>
          <p className="mt-2 text-3xl font-bold">{tx("You save")} {money(total)}</p>
          <p className="mt-1 text-sm font-semibold text-[#f7dc95]">{tx("Your code saves you an extra")} {money(codeOff)} {tx("on top of our sale prices")}</p>
          {normal > 0 && <p className="mt-1 text-sm text-white/75">{money(normal)} → {money(quote.subtotal - quote.discountTotal)} {tx("for your items")}</p>}
        </div>
        <div className="space-y-3 p-6 text-sm">
          <dl className="space-y-1.5">
            <div className="flex justify-between"><dt className="text-muted">{tx("Normal price of your items")}</dt><dd>{money(normal)}</dd></div>
            {offers > 0.004 && <div className="flex justify-between"><dt className="text-muted">{tx("Our sale prices and SuperPrice")}</dt><dd className="text-brand-700">−{money(offers)}</dd></div>}
            {others.map((d) => <div key={d.name} className="flex justify-between"><dt className="text-muted">{d.name}</dt><dd className="text-brand-700">−{money(d.amount)}</dd></div>)}
            <div className="flex justify-between font-semibold"><dt>{tx("Your code")} {code}</dt><dd className="text-brand-700">−{money(codeOff)}</dd></div>
            <div className="flex justify-between border-t border-line pt-1.5 font-bold"><dt>{tx("Total you save")}</dt><dd className="text-brand-700">{money(total)}</dd></div>
          </dl>
          <div className="rounded-xl bg-brand-50 p-3 text-xs leading-relaxed text-ink/80">
            <p className="font-semibold text-ink">{tx("How your code works with our offers")}</p>
            <p className="mt-1">{xmas ? tx("The Christmas code is up to 10% extra off, on top of our already discounted prices.") : tx("The code comes on top of our sale prices.")} {tx("Every product has a minimum price we can't go below, so items already on a deep sale get less off, and items with a SuperPrice (already our best price) keep that price.")}</p>
            {quote.couponNote && <p className="mt-1">{tx(quote.couponNote)}</p>}
          </div>
          <p className="rounded-xl border border-[#e8c06a]/60 bg-[#fff8e6] p-3 text-center font-semibold">🎁 {tx("We'll add some free samples to your bag.")}</p>
          <div className="flex items-center justify-between gap-3 pt-1">
            {xmas ? <a href="/christmas/terms/" target="_blank" className="text-xs text-muted underline">{tx("Terms and conditions apply")}</a> : <span />}
            <button onClick={onClose} className="rounded-full bg-ink px-6 py-2.5 text-sm font-bold text-white">{tx("Continue")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Opens the savings pop-up once per code, the first time the code is accepted (bag drawer, cart page or checkout). */
export function useSavingsPopup(always = false) {
  const { code, quote } = useShop();
  const [open, setOpen] = useState(false);
  const shown = useRef<string>("");
  const applied = !!code && !!quote && !quote.couponError && quote.discounts.some((d) => d.code?.toLowerCase() === code.toLowerCase() && d.amount > 0);
  useEffect(() => {
    if (!applied) return;
    const k = code.toUpperCase();
    // At checkout it always shows once per visit; elsewhere once per code per session.
    let seen = shown.current === k;
    if (!always) try { seen = seen || sessionStorage.getItem(`savings:${k}`) === "1"; sessionStorage.setItem(`savings:${k}`, "1"); } catch { /* private mode */ }
    shown.current = k;
    if (!seen) setOpen(true);
  }, [applied, code, always]);
  return { open, close: () => setOpen(false), reopen: () => setOpen(true) };
}

export function CouponBox({ checkout = false }: { checkout?: boolean }) {
  const tx = useT();
  const { code, setCode, quote, giftCard, setGiftCard } = useShop();
  // A saved code that needs a bigger bag (gift hunt, Christmas card, referral) waits quietly: it is not shown in the
  // box with an error, and applies by itself once the bag reaches the amount (owner, 18 Dec 2026).
  const minSpend = code && quote?.couponError ? /(?:Spend at least|orders over) \$(\d+(?:\.\d+)?)/i.exec(quote.couponError) : null;
  const waiting = minSpend ? Number(minSpend[1]) : 0;
  const [v, setV] = useState(code);
  const pop = useSavingsPopup(checkout);
  useEffect(() => setV(waiting ? "" : code), [code, waiting]); // a code applied elsewhere (gift hunt, Christmas card) shows here too
  const applied = code && quote && !quote.couponError && quote.discounts.some((d) => d.code?.toLowerCase() === code.toLowerCase());
  // Free-samples codes (Christmas card / gift hunt freebies): nothing off the prices.
  const freebies = !!applied && quote!.discounts.some((d) => d.code?.toLowerCase() === code.toLowerCase() && d.amount === 0 && /sample/i.test(d.name));
  // Gift card codes (GC-…) go in the same box and sit alongside a discount code.
  const apply = (raw: string) => (/^GC-/i.test(raw) ? (setGiftCard(raw), setV(code)) : setCode(raw));
  return (
    <div>
      <form onSubmit={(e) => (e.preventDefault(), v.trim() && apply(v.trim()))} className="flex gap-2">
        <input value={v} onChange={(e) => setV(e.target.value.toUpperCase())} placeholder={tx("Discount or gift code")} aria-label={tx("Discount code or gift card")} className="w-full rounded-lg border border-line px-3 py-2 text-sm uppercase outline-none focus:border-brand-500" />
        {code && !waiting ? (
          <button type="button" onClick={() => (setCode(""), setV(""))} className="rounded-lg border border-line px-3 text-sm">{tx("Remove")}</button>
        ) : (
          <button className="rounded-lg border border-line px-4 text-sm font-semibold hover:bg-brand-50">{tx("Apply")}</button>
        )}
      </form>
      {code && quote?.couponError && !waiting && <p className="mt-1 text-xs text-sale">{tx(quote.couponError)}</p>}
      {waiting > 0 && quote && <p className="mt-1 text-xs text-muted">🎁 {tx("Your code is saved. It applies by itself when your bag reaches")} {money(waiting)}{quote.subtotal < waiting ? ` (${tx("add")} ${money(waiting - quote.subtotal)})` : ""}. <button type="button" onClick={() => (setCode(""), setV(""))} className="underline">{tx("Remove")}</button></p>}
      {pop.open && <SavingsPopup onClose={pop.close} />}
      {applied && <p className="mt-1 text-xs font-semibold text-brand-700">{tx("Code")} {code} {tx("applied")}</p>}
      {applied && <p className="mt-0.5 text-xs text-muted">{freebies ? tx("One free Christmas sample with every product you buy. Our team picks them.") : <>{/^(XMAS-|MERRYXMAS$)/i.test(code) ? tx("Up to 10% extra off, on top of our sale prices.") : ""} {tx("Each item stops at its minimum price.")}</>} {quote?.couponNote ? tx(quote.couponNote) : ""} <button type="button" onClick={pop.reopen} className="underline">{tx("See your savings")}</button></p>}
      {code && !waiting && /^(XMAS-|MERRYXMAS$)/i.test(code) && <p className="mt-0.5 text-xs text-muted"><a href="/christmas/terms/" target="_blank" className="underline underline-offset-2 hover:text-ink">{tx("Terms and conditions apply")}</a></p>}
      {giftCard && (
        <p className={`mt-1 flex items-center justify-between gap-2 text-xs ${quote?.giftCardError ? "text-sale" : "font-semibold text-brand-700"}`}>
          <span>{quote?.giftCardError ?? (quote?.giftCard ? `Gift card ${giftCard} · ${money(quote.giftCard.balance)} balance` : `Gift card ${giftCard}`)}</span>
          <button type="button" onClick={() => setGiftCard("")} className="font-normal text-muted underline">{tx("Remove")}</button>
        </p>
      )}
    </div>
  );
}

export function Totals({ big = false }: { big?: boolean }) {
  const tx = useT();
  const { subtotal, delivery, total, quote, lines } = useShop();
  const s = useSettings();
  const saleSavings = lines.reduce((sum, l) => sum + (l.product.compareAt && l.product.compareAt > l.product.price ? (l.product.compareAt - l.product.price) * l.qty : 0), 0);
  const minOrder = quote?.minOrder ?? s.checkout.minOrder;
  return (
    <dl className={`space-y-2 text-sm ${big ? "" : ""}`}>
      <div className="flex justify-between"><dt>{tx("Subtotal")}</dt><dd>{money(subtotal)}</dd></div>
      {quote?.discounts.map((d) => (
        <div key={d.name + d.code} className="flex justify-between text-brand-700"><dt>{d.name}{d.code ? ` (${d.code})` : ""}</dt><dd>{d.amount > 0 ? `−${money(d.amount)}` : tx("Free")}</dd></div>
      ))}
      <div className="flex justify-between"><dt>{tx("Delivery")}</dt><dd>{delivery === 0 ? (quote?.prime?.free ? `${tx("Free")} · SuperPrime` : tx("Free")) : money(delivery)}</dd></div>
      {!!quote?.prime?.fee && <div className="flex justify-between"><dt>SuperPrime ({quote.prime.choice === "year" ? tx("1 year") : tx("30 days")})</dt><dd>{money(quote.prime.fee)}</dd></div>}
      {quote?.giftCard && quote.giftCard.amount > 0 && <div className="flex justify-between text-brand-700"><dt>{tx("Gift card")} ({quote.giftCard.code})</dt><dd>−{money(quote.giftCard.amount)}</dd></div>}
      <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>{tx("Total")}</dt><dd>{money(total)}</dd></div>
      {saleSavings > 0 && <p className="text-xs text-brand-700">You're saving {money(saleSavings + (quote?.discountTotal ?? 0))} on this order</p>}
      {minOrder > 0 && subtotal < minOrder && <p className="text-xs text-sale">Minimum order is {money(minOrder)}</p>}
    </dl>
  );
}
