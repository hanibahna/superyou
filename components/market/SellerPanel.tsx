"use client";

import Link from "next/link";
import { useState } from "react";
import { money } from "@/lib/format";

export type MarketOffer = {
  sellerId: string; sellerName: string; sellerSlug: string; self: boolean; rating: number; ratings: number; area: string;
  price: number; stock: number; inStock: boolean; cartId: string; best?: boolean; expiry?: string; prepHours: number;
  /** Layer 3: what this seller adds (never below SuperYou's 10 days). */
  returnDays: number; warrantyMonths: number; wasPrice?: number; dealUntil?: string;
};

/** Marketplace: who sells this item, and the other sellers' prices (one tap to buy from another seller). */
export function SellerPanel({ offers, offer, onPick, warranty = false }: { offers: MarketOffer[]; offer: MarketOffer; onPick: (id: string) => void; warranty?: boolean }) {
  const [open, setOpen] = useState(false);
  const live = offers.filter((o) => o.inStock);
  const others = offers.filter((o) => o.sellerId !== offer.sellerId);
  const from = live.length ? Math.min(...live.map((o) => o.price)) : 0;
  return (
    <div className="mt-4 rounded-2xl border border-line">
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
        <p className="min-w-0">
          <span className="text-muted">Sold by </span>
          {offer.self ? <b>SuperYou</b> : <Link href={`/sellers/${offer.sellerSlug}/`} className="font-semibold underline underline-offset-2">{offer.sellerName}</Link>}
          {!offer.self && offer.ratings > 0 && <span className="text-muted"> · ★ {offer.rating.toFixed(1)} ({offer.ratings})</span>}
          <span className="block text-xs text-muted">
            {offer.self ? "Packed and delivered by SuperYou" : `Ships from ${offer.area} · delivered by SuperYou`}
            {offer.expiry ? ` · expiry ${offer.expiry}` : ""}
          </span>
        </p>
        {offer.best && live.length > 1 && <span className="shrink-0 rounded-full bg-[#ecfdf3] px-2 py-0.5 text-xs font-semibold text-[#046c4e]">Best price</span>}
      </div>
      {others.length > 0 && (
        <>
          <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between border-t border-line px-4 py-2.5 text-sm font-semibold">
            <span>{offers.length} sellers{from ? <span className="font-normal text-muted"> · from {money(from)}</span> : null}</span>
            <span className="text-muted">{open ? "−" : "+"}</span>
          </button>
          {open && (
            <ul className="divide-y divide-line border-t border-line">
              {offers.map((o) => (
                <li key={o.sellerId} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{o.self ? "SuperYou" : o.sellerName}</p>
                    <p className="text-xs text-muted">
                      {o.self ? "Zalka" : o.area}{!o.self && o.ratings > 0 ? ` · ★ ${o.rating.toFixed(1)}` : ""}{o.expiry ? ` · exp ${o.expiry}` : ""}
                      {o.inStock ? (o.stock <= 3 ? ` · only ${o.stock} left` : "") : " · sold out"}
                      {o.returnDays > 10 ? ` · ${o.returnDays}-day returns` : ""}{o.warrantyMonths > 0 && warranty ? ` · ${o.warrantyMonths}-mo warranty` : ""}
                    </p>
                  </div>
                  {o.wasPrice && <span className="mr-1 text-xs text-muted line-through">{money(o.wasPrice)}</span>}
                  <span className="font-bold">{money(o.price)}</span>
                  {o.dealUntil && <span className="block text-[11px] font-semibold text-[#cc0c39]">Deal until {new Date(o.dealUntil + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
                  {o.sellerId === offer.sellerId ? (
                    <span className="w-20 text-center text-xs font-semibold text-brand-600">Selected</span>
                  ) : (
                    <button disabled={!o.inStock} onClick={() => { onPick(o.sellerId); setOpen(false); }} className="w-20 rounded-lg border border-ink py-1.5 text-xs font-semibold disabled:opacity-40">Choose</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
