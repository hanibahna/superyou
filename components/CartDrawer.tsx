"use client";

import { Fragment } from "react";
import { MARKET } from "@/lib/market-mode";
import { BfCartBar } from "./BlackFriday";

import { cleanName } from "@/lib/data/catalog";
import { LinePlan } from "./SubscribePlan";
import Link from "next/link";
import { useT } from "@/lib/site-context";
import { RewardLadder } from "./RewardLadder";
import { CouponBox, GiftPicker, Totals } from "./CartPromos";
import { money } from "@/lib/format";
import { useShop } from "@/lib/store";
import { CloseIcon } from "./Icons";
import { ProductImage } from "./ProductImage";
import { DeliverySplit, ShipBadge } from "./ShipBadge";
import { PriceMatchBadge, SuperPriceReveal } from "./PriceMatch";
import { BulkNote } from "./Bulk";
import { SuperPrimeTeaser } from "./SuperPrime";
import { useEffect, useState } from "react";

// Phones: the bag footer keeps only totals and the two buttons, so it never runs off the screen.
function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 767px)");
    const on = () => setPhone(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
}

export function CartDrawer() {
  const tx = useT();
  const { drawerOpen, setDrawerOpen, detailed, subtotal, setQty, remove, lastAdded, toChoose, clearToChoose } = useShop();
  const phone = usePhone();
  const just = lastAdded && Date.now() - lastAdded.at < 15_000 ? detailed.find((l) => l.productId === lastAdded.id) : undefined;
  if (!drawerOpen) return null;
  // Offer bars: above the list on desktop; on phones they scroll with it so the buttons stay on screen.
  const top = (
    <>
      <BfCartBar saving={detailed.reduce((sum, l) => sum + (l.product.compareAt && l.product.compareAt > l.product.price ? (l.product.compareAt - l.product.price) * l.qty : 0), 0)} />
      <RewardLadder />
      {just && <SuperPriceReveal key={lastAdded!.at} p={{ ...just.product }} />}
      {toChoose.length > 0 && (
        <div className="mx-4 mt-3 rounded-xl border border-[#f3c4d2] bg-[#fdf2f6] p-3 text-sm">
          <div className="flex items-start justify-between gap-2">
            <b>{tx("Choose a shade, flavour or size to add:")}</b>
            <button onClick={clearToChoose} aria-label={tx("Close")} className="text-muted">✕</button>
          </div>
          <ul className="mt-1.5 space-y-1">
            {toChoose.map((p) => <li key={p.slug}><a href={`/products/${p.slug}/`} className="font-semibold underline underline-offset-2">{p.brand} {p.name} →</a></li>)}
          </ul>
        </div>
      )}
    </>
  );

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
      <aside className="absolute right-0 top-0 flex h-[100dvh] max-h-full w-full max-w-md flex-col bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-3 md:p-5">
          <h2 className="text-lg font-semibold">{tx("Your bag")}</h2>
          <button onClick={() => setDrawerOpen(false)} aria-label={tx("Close cart")}>
            <CloseIcon />
          </button>
        </div>

        {!phone && top}

        <div className={`min-h-0 flex-1 overflow-y-auto ${phone ? "" : "p-5"}`}>
          {phone && top}
          <div className={phone ? "p-5" : ""}>
          {detailed.length === 0 ? (
            <p className="py-16 text-center text-muted">{tx("Your bag is empty.")}</p>
          ) : (
            <ul className="space-y-4">
              {MARKET && new Set(detailed.map((l) => l.product.seller ?? "")).size > 1 && <li className="rounded-lg bg-[#f0f9fa] p-2 text-xs">{tx("Items from")} {new Set(detailed.map((l) => l.product.seller ?? "")).size} {tx("sellers, delivered together by SuperYou in one parcel.")}</li>}
              {(MARKET ? [...detailed].sort((a, b) => (a.product.seller ?? "").localeCompare(b.product.seller ?? "")) : detailed).map(({ product, qty, lineTotal, every, start, forMonths }, i, arr) => (
                <Fragment key={product.id}>
                {MARKET && (i === 0 || (arr[i - 1].product.seller ?? "") !== (product.seller ?? "")) && <li className="border-b border-line pb-1 text-xs font-bold uppercase tracking-wide text-muted">{tx("Sold by")} {product.seller ?? "SuperYou"}</li>}
                <li className="flex gap-3">
                  <ProductImage product={product} className="h-20 w-20 shrink-0 rounded-lg" />
                  <div className="flex flex-1 flex-col">
                    <p className="text-xs font-semibold uppercase text-muted">{product.brand}</p>
                    <p className="text-sm font-medium leading-snug">{cleanName(product.name)}</p>
                    {product.variant && <p className="text-xs text-muted">{product.variant}</p>}
                    <ShipBadge quiet p={product} className="mt-1 self-start" />
                    <PriceMatchBadge p={product} className="mt-1 self-start" />
                    <LinePlan name={product.name} productId={product.id} every={every} start={start} forMonths={forMonths} />
                    <BulkNote productId={product.id} qty={qty} every={every} className="mt-1 self-start" />
                    <div className="mt-auto flex items-center justify-between">
                      <Qty qty={qty} onChange={(n) => setQty(product.id, n)} />
                      <span className="text-right text-sm font-semibold">
                        {product.compareAt && product.compareAt > product.price && <span className="mr-1 text-xs font-normal text-muted line-through">{money(product.compareAt * qty)}</span>}
                        {money(lineTotal)}
                      </span>
                    </div>
                  </div>
                  <button onClick={() => remove(product.id)} className="self-start text-muted hover:text-ink" aria-label={tx("Remove")}>
                    <CloseIcon width={16} height={16} />
                  </button>
                </li>
                </Fragment>
              ))}
            </ul>
          )}
          {detailed.length > 0 && (
            <DeliverySplit items={detailed.map((l) => l.product)} className="mt-4" />
          )}
          {detailed.length > 0 && <div className="mt-5"><GiftPicker compact /></div>}
          {detailed.length > 0 && phone && (
            <div className="mt-5 space-y-3">
              <SuperPrimeTeaser />
              <CouponBox />
            </div>
          )}
          </div>
        </div>

        {detailed.length > 0 && (
          <div className="shrink-0 border-t border-line px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:p-5">
            {!phone && <SuperPrimeTeaser className="mb-3" />}
            {!phone && <CouponBox />}
            <div className="mb-3 md:my-3"><Totals /></div>
            <Link
              href="/checkout/"
              onClick={() => setDrawerOpen(false)}
              className="block rounded-lg bg-brand-500 py-3 text-center font-semibold text-white hover:bg-brand-600"
            >
              {tx("Checkout")}
            </Link>
            <Link href="/cart/" onClick={() => setDrawerOpen(false)} className="mt-1 block py-2 text-center text-sm text-muted hover:underline">
              {tx("View full cart")}
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}

export function Qty({ qty, onChange }: { qty: number; onChange: (n: number) => void }) {
  const tx = useT();
  return (
    <div className="flex items-center rounded-lg border border-line">
      <button onClick={() => onChange(qty - 1)} className="px-2.5 py-1 text-muted hover:text-ink" aria-label={tx("Decrease")}>−</button>
      <span className="w-6 text-center text-sm">{qty}</span>
      <button onClick={() => onChange(qty + 1)} className="px-2.5 py-1 text-muted hover:text-ink" aria-label={tx("Increase")}>+</button>
    </div>
  );
}
