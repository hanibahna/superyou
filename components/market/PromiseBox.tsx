"use client";

import Link from "next/link";
import { LEGAL_RETURN_DAYS, PLATFORM_PROMISE, RETURN_RULE_TEXT, type ProductRule } from "@/lib/market-promise";

/** Product page (marketplace copy): what you're promised, in three layers. */
export function PromiseBox({ rule, seller, area, by, expiry, returnDays, warrantyMonths, self }: { rule: ProductRule; seller: string; area?: string; by: string; expiry?: string; returnDays: number; warrantyMonths: number; self: boolean }) {
  const window = rule.returns === "none" ? null : returnDays;
  return (
    <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line text-sm">
      <section className="p-3.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted">SuperYou promise · every seller</p>
        <ul className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {PLATFORM_PROMISE.map((x) => (
            <li key={x.title} className="flex gap-1.5"><span className="text-[#067d62]">✓</span><span>{x.href ? <Link href={x.href} className="font-semibold hover:underline">{x.title}</Link> : <b>{x.title}</b>}<span className="block text-xs text-muted">{x.text}</span></span></li>
          ))}
        </ul>
      </section>
      <section className="p-3.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted">This product</p>
        <p className="mt-1.5">↩ {RETURN_RULE_TEXT[rule.returns]}</p>
        {rule.note && <p className="mt-1 text-xs text-muted">ⓘ {rule.note}</p>}
      </section>
      <section className="p-3.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted">This offer · sold by {seller}</p>
        <ul className="mt-1.5 space-y-1">
          <li>🚚 {self ? "Packed and delivered by SuperYou" : `Ships from ${area ?? "the seller"}, checked and delivered by SuperYou`} · <b>by {by}</b></li>
          {expiry && <li>📅 Expiry {expiry}</li>}
          {window && <li>↩ {window}-day returns{window > LEGAL_RETURN_DAYS ? <span className="ms-1 rounded bg-[#e6f4f1] px-1.5 text-xs font-semibold text-[#067d62]">seller extra</span> : null}</li>}
          {warrantyMonths > 0 && rule.warranty && <li>🛡 {warrantyMonths}-month seller warranty <span className="ms-1 rounded bg-[#e6f4f1] px-1.5 text-xs font-semibold text-[#067d62]">seller extra</span></li>}
        </ul>
      </section>
    </div>
  );
}
