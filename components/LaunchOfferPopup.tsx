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
    // Several shades, colours or sizes: the shopper picks one on the product page (nothing is chosen for them).
    if ((p.variantCount ?? 1) > 1) { window.location.href = `/products/${p.slug}/`; return; }
    add(p);
    setDrawerOpen(false); // stay in the pop-up so several can be added
    setAdded((a) => ({ ...a, [p.id]: true }));
  };
  const count = Object.keys(added).length;

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Website launch offer: 30% off">
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[88dvh] w-full sm:max-h-[92vh] max-w-[760px] overflow-y-auto rounded-t-[28px] text-[#fbf2df] shadow-2xl sm:rounded-[28px]"
        style={{ background: "radial-gradient(120% 85% at 50% 0%, #c0262f 0%, #8f1820 50%, #5c0d13 100%)" }}
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-[22px] border-2" style={{ borderColor: "rgba(232,192,106,0.55)" }} />
        <button onClick={() => setOpen(false)} aria-label={tx("Close")} className="absolute end-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/25 text-2xl leading-none text-[#fbf2df] hover:bg-black/40">×</button>
        <div className="relative px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-6 text-center sm:px-10 sm:pb-7 sm:pt-10">
          <img src="/brand/superyou-logo-white.svg" alt="SuperYou" width={200} height={22} className="mx-auto h-[18px] w-[164px] sm:h-[22px] sm:w-[200px]" />
          <p className="mt-3 text-[12px] font-bold uppercase tracking-[0.28em] text-[#e8c06a] sm:mt-5 sm:text-sm">{tx("Launching our website")}</p>
          <p className="mt-1 flex items-center justify-center gap-3 leading-none">
            <span className="font-serif text-[68px] font-semibold leading-[0.9] text-[#f2cf7e] sm:text-[112px]" style={{ fontFamily: "'Crimson Text', var(--font-fraunces), Georgia, serif", textShadow: "0 0 30px rgba(242,207,126,0.45), 0 4px 0 rgba(0,0,0,0.25)" }}>30%</span>
            <span className="self-end pb-2 text-[34px] font-extrabold tracking-[0.06em] sm:pb-3 sm:text-[56px]">{tx("OFF")}</span>
          </p>
          <p className="mt-1 text-[13px] font-semibold text-[#fbf2df]/90 sm:mt-2 sm:text-xl">{BRANDS}</p>

          <ul className="mt-4 flex flex-col gap-2 text-start sm:mt-6 sm:grid sm:grid-cols-3 sm:gap-4">
            {items.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-black/15 p-2 sm:flex-col sm:items-stretch sm:gap-0 sm:bg-transparent sm:p-0">
                <a href={`/products/${p.slug}/`} className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-xl border-2 bg-[#F5F5F5] sm:aspect-square sm:h-auto sm:w-full sm:rounded-2xl" style={{ borderColor: "rgba(232,192,106,0.55)" }}>
                  {p.image && <img src={p.image} alt={shortTitle(p)} loading="lazy" className="h-[86%] w-[86%] object-contain" />}
                </a>
                <div className="min-w-0 flex-1 sm:flex-none">
                  <p className="line-clamp-2 text-[13px] font-semibold leading-tight sm:mt-2 sm:min-h-[2.5em] sm:text-center sm:text-sm">{shortTitle(p)}</p>
                  <p className="mt-1 flex items-baseline gap-2 sm:justify-center">
                    <span className="text-base font-bold text-[#f2cf7e] sm:text-lg">{(p.variantCount ?? 1) > 1 ? `${tx("From")} ` : ""}{money(p.price)}</span>
                    {p.compareAt && p.compareAt > p.price ? <s className="text-xs text-[#fbf2df]/60">{money(p.compareAt)}</s> : null}
                  </p>
                </div>
                <button
                  onClick={() => addOne(p)}
                  aria-label={`${tx("Add to bag")}: ${shortTitle(p)}`}
                  className="min-h-[44px] shrink-0 rounded-full px-4 text-sm font-bold text-[#1b2a22] transition active:scale-[0.98] sm:mt-2 sm:w-full sm:px-3"
                  style={{ background: added[p.id] ? "#fbf2df" : "linear-gradient(135deg,#f7dc95,#e8c06a 55%,#c99a3e)" }}
                >
                  {added[p.id] ? `✓ ${tx("Added")}` : (p.variantCount ?? 1) > 1 ? tx("Choose") : <><span className="sm:hidden">{tx("Add")}</span><span className="hidden sm:inline">{tx("Add to bag")}</span></>}
                </button>
              </li>
            ))}
          </ul>

          <div className="sticky bottom-0 -mx-4 mt-4 flex items-center justify-center gap-3 bg-[#5c0d13]/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:mt-6 sm:bg-transparent sm:p-0 sm:backdrop-blur-0">
            {count > 0 ? (
              <button onClick={() => { setOpen(false); setDrawerOpen(true); }} className="min-h-[48px] rounded-full bg-[#fbf2df] px-6 text-base font-bold text-[#5c0d13] sm:px-8">
                {tx("View bag")} ({count})
              </button>
            ) : (
              <span className="rounded-full px-5 py-2.5 text-sm font-bold uppercase tracking-[0.12em] text-[#1b2a22] sm:px-8 sm:py-3 sm:text-base" style={{ background: "linear-gradient(135deg,#f7dc95,#e8c06a 55%,#c99a3e)" }}>{tx("Limited time only")}</span>
            )}
            <button onClick={() => setOpen(false)} className="min-h-[44px] px-4 text-sm font-semibold text-[#fbf2df]/85 underline underline-offset-4">{tx("Keep shopping")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Home page, first thing on the screen while the offer runs: the 30% launch offer with a countdown.
 *  "Shop the offer" opens the launch pop-up, where each product goes straight into the bag. */
export function LaunchOfferBanner({ items, endsAt }: { items: CardItem[]; endsAt: string }) {
  const tx = useT();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const id = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(id); }, []);
  const left = Date.parse(endsAt) - (now ?? 0);
  if (!items.length || (now !== null && left <= 0)) return null;
  const d = Math.floor(left / 864e5), h = Math.floor((left % 864e5) / 36e5), m = Math.floor((left % 36e5) / 6e4);
  const ends = now === null ? "" : d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
  return (
    <section className="container-x pt-3 md:pt-5" aria-label={tx("Launch offer: 30% off")}>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("launch:open"))}
        className="relative flex w-full items-center gap-2.5 overflow-hidden rounded-2xl px-3.5 py-3 text-start text-[#fbf2df] shadow-md md:gap-6 md:px-8 md:py-5"
        style={{ background: "radial-gradient(120% 140% at 0% 0%, #c0262f 0%, #8f1820 55%, #5c0d13 100%)" }}
      >
        <span aria-hidden className="pointer-events-none absolute inset-1.5 rounded-[14px] border" style={{ borderColor: "rgba(232,192,106,0.5)" }} />
        <span className="shrink-0 font-serif text-[34px] font-semibold leading-none text-[#f2cf7e] md:text-[64px]" style={{ fontFamily: "'Crimson Text', var(--font-fraunces), Georgia, serif" }}>30%</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.16em] text-[#e8c06a] md:text-xs md:tracking-[0.2em]">{tx("Launch offer")}<span className="hidden md:inline">{ends && <> · {tx("ends in")} {ends}</>}</span></span>
          <span className="mt-0.5 line-clamp-2 block text-[13px] font-semibold md:text-lg">{BRANDS}</span>
          {ends && <span className="mt-0.5 block text-[11px] text-[#f2cf7e] md:hidden">{tx("Ends in")} {ends}</span>}
        </span>
        <span className="hidden shrink-0 gap-2 md:flex">
          {items.slice(0, 3).map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={p.image} alt="" width={56} height={56} className="h-14 w-14 rounded-xl bg-white object-contain p-1" />
          ))}
        </span>
        <span className="shrink-0 rounded-full bg-[#f2cf7e] px-3 py-2 text-xs font-bold text-[#5c0d13] md:px-5 md:text-sm"><span className="md:hidden">{tx("Shop")} →</span><span className="hidden md:inline">{tx("Shop the offer")}</span></span>
      </button>
    </section>
  );
}
