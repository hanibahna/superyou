"use client";

// Website launch pop-up (same design as the launch post): 30% off Avène, A-Derma, Ducray, René Furterer.
// Opens when the site is opened (first page of a visit), at most once a day per device, until the offer ends.
// Each product can go straight into the bag from the pop-up.

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { claimAutoOpen } from "@/lib/popup-gate";
import { money } from "@/lib/format";
import { useShop } from "@/lib/store";
import { useT } from "@/lib/site-context";
import type { CardItem } from "@/lib/listing";

const KEY = "sy:launch30";
const BRANDS = "Avène · A-Derma · Ducray · René Furterer";
const shortTitle = (p: CardItem) => {
  const n = p.name.replace(/\s*\(.*?\)\s*/g, " ").trim();
  return n.toLowerCase().startsWith(p.brand.toLowerCase()) ? n : `${p.brand} ${n}`;
};

/** Anywhere on the site: window.dispatchEvent(new Event("launch:open")) opens the pop-up again. */
export function LaunchOfferPopup({ items, endsAt }: { items: CardItem[]; endsAt: string }) {
  const tx = useT();
  const path = usePathname();
  const { add, setDrawerOpen } = useShop();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const live = items.length > 0 && Date.now() < Date.parse(endsAt);
  const blocked = /^\/(checkout|order|pay|admin|cart)/.test(path.replace(/^\/(ar|fr)(?=\/)/, ""));

  useEffect(() => {
    if (!live || blocked) return;
    const reopen = () => setOpen(true);
    window.addEventListener("launch:open", reopen);
    let last = 0;
    try { last = Number(localStorage.getItem(KEY) ?? 0); } catch { /* private mode */ }
    let seenThisVisit = false;
    try { seenThisVisit = !!sessionStorage.getItem(KEY); } catch { /* private mode */ }
    if (!seenThisVisit && Date.now() - last > 864e5) {
      const t = setTimeout(() => {
        setOpen(true);
        claimAutoOpen("launch30"); // no other pop-up this visit
        try { localStorage.setItem(KEY, String(Date.now())); sessionStorage.setItem(KEY, "1"); } catch { /* ignore */ }
      }, 1200);
      return () => { clearTimeout(t); window.removeEventListener("launch:open", reopen); };
    }
    return () => window.removeEventListener("launch:open", reopen);
  }, [live, blocked]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [open]);

  if (!live || !open) return null;

  const addOne = (p: CardItem) => {
    add(p);
    setDrawerOpen(false); // stay in the pop-up so several can be added
    setAdded((a) => ({ ...a, [p.id]: true }));
  };
  const count = Object.keys(added).length;

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Website launch offer: 30% off">
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[92vh] w-full max-w-[760px] overflow-y-auto rounded-t-[28px] text-[#fbf2df] shadow-2xl sm:rounded-[28px]"
        style={{ background: "radial-gradient(120% 85% at 50% 0%, #c0262f 0%, #8f1820 50%, #5c0d13 100%)" }}
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-[22px] border-2" style={{ borderColor: "rgba(232,192,106,0.55)" }} />
        <button onClick={() => setOpen(false)} aria-label={tx("Close")} className="absolute end-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/25 text-2xl leading-none text-[#fbf2df] hover:bg-black/40">×</button>
        <div className="relative px-5 pb-7 pt-8 text-center sm:px-10 sm:pt-10">
          <img src="/brand/superyou-logo-white.svg" alt="SuperYou" width={200} height={22} className="mx-auto h-[22px] w-[200px]" />
          <p className="mt-5 text-[13px] font-bold uppercase tracking-[0.3em] text-[#e8c06a] sm:text-sm">{tx("Launching our website")}</p>
          <p className="mt-1 flex items-center justify-center gap-3 leading-none">
            <span className="font-serif text-[88px] font-semibold leading-[0.9] text-[#f2cf7e] sm:text-[112px]" style={{ fontFamily: "'Crimson Text', var(--font-fraunces), Georgia, serif", textShadow: "0 0 30px rgba(242,207,126,0.45), 0 4px 0 rgba(0,0,0,0.25)" }}>30%</span>
            <span className="self-end pb-3 text-[44px] font-extrabold tracking-[0.06em] sm:text-[56px]">{tx("OFF")}</span>
          </p>
          <p className="mt-2 text-base font-semibold text-[#fbf2df]/90 sm:text-xl">{BRANDS}</p>

          <ul className="mt-6 grid grid-cols-2 gap-3 text-start sm:grid-cols-3 sm:gap-4">
            {items.map((p) => (
              <li key={p.id} className="flex flex-col">
                <a href={`/products/${p.slug}/`} className="flex aspect-square items-center justify-center rounded-2xl border-2 bg-[#F5F5F5]" style={{ borderColor: "rgba(232,192,106,0.55)" }}>
                  {p.image && <img src={p.image} alt={shortTitle(p)} loading="lazy" className="h-[86%] w-[86%] object-contain" />}
                </a>
                <p className="mt-2 line-clamp-2 min-h-[2.5em] text-center text-[13px] font-semibold leading-tight sm:text-sm">{shortTitle(p)}</p>
                <p className="mt-1 flex items-baseline justify-center gap-2">
                  <span className="text-lg font-bold text-[#f2cf7e]">{(p.variantCount ?? 1) > 1 ? `${tx("From")} ` : ""}{money(p.price)}</span>
                  {p.compareAt && p.compareAt > p.price ? <s className="text-xs text-[#fbf2df]/60">{money(p.compareAt)}</s> : null}
                </p>
                <button
                  onClick={() => addOne(p)}
                  className="mt-2 min-h-[44px] w-full rounded-full px-3 text-sm font-bold text-[#1b2a22] transition active:scale-[0.98]"
                  style={{ background: added[p.id] ? "#fbf2df" : "linear-gradient(135deg,#f7dc95,#e8c06a 55%,#c99a3e)" }}
                >
                  {added[p.id] ? `✓ ${tx("Added")}` : tx("Add to bag")}
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            {count > 0 ? (
              <button onClick={() => { setOpen(false); setDrawerOpen(true); }} className="min-h-[48px] rounded-full bg-[#fbf2df] px-8 text-base font-bold text-[#5c0d13]">
                {tx("View bag")} ({count})
              </button>
            ) : (
              <span className="rounded-full px-8 py-3 text-base font-bold uppercase tracking-[0.12em] text-[#1b2a22]" style={{ background: "linear-gradient(135deg,#f7dc95,#e8c06a 55%,#c99a3e)" }}>{tx("Limited time only")}</span>
            )}
            <button onClick={() => setOpen(false)} className="min-h-[44px] px-4 text-sm font-semibold text-[#fbf2df]/85 underline underline-offset-4">{tx("Keep shopping")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
