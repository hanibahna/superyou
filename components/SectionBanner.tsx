"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useGrowth, useT } from "@/lib/site-context";

export type SectionBannerData = { banner: { title: string; text: string; cta: string; href: string; image: string; bg: string }; tips: string[]; app: { label: string; href: string } };

/**
 * Compact strip in each shop section (Admin → Sections & AI): a slim ad banner and a rotating tip.
 * The help buttons (WhatsApp, SuperScan, track order) live in the header now, so they aren't repeated here. Kept short so products start above the fold on phones, iPads and desktops.
 */
export function SectionBanner({ s }: { s: SectionBannerData }) {
  const tx = useT();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (s.tips.length < 2) return;
    const t = setInterval(() => setI((n) => n + 1), 7000);
    return () => clearInterval(t);
  }, [s.tips.length]);
  const videoOn = useGrowth().videoCalls !== false;
  // Video calls switched off: the video-call banner becomes a pointer to the routine finder.
  const b = !videoOn && /video-consult|video call/i.test(`${s.banner.href} ${s.banner.cta}`) ? { ...s.banner, title: "Not sure what to choose?", text: "Answer a few questions and get a routine from products in stock, or ask our pharmacist on WhatsApp.", cta: "Find my routine", href: "/routine/" } : s.banner;
  // The tip card's link is dropped when it goes where the banner already goes (both "Routine finder").
  const appLink = s.app.href && s.app.href.replace(/\/$/, "") !== (b.href || "").replace(/\/$/, "") ? s.app : null;
  // On a search, show tips about what was searched first ("sunscreen" → sun tips), when there are any.
  const [q, setQ] = useState("");
  useEffect(() => setQ((new URLSearchParams(window.location.search).get("q") ?? "").toLowerCase().trim()), []);
  const words = q.split(/\s+/).filter((w) => w.length > 2).map((w) => w.replace(/s$/, ""));
  const syn: Record<string, string[]> = { sunscreen: ["sun", "spf", "uv"], sunblock: ["sun", "spf"], spf: ["sun", "spf"], acne: ["blemish", "breakout", "acne"], shampoo: ["hair", "scalp"], serum: ["serum", "vitamin c", "retinol"] };
  const keys = words.flatMap((w) => [w, ...(syn[w] ?? [])]);
  const matched = keys.length ? s.tips.filter((tip) => keys.some((k) => tip.toLowerCase().includes(k))) : [];
  const tips = matched.length ? matched : s.tips;
  return (
    <div className="mb-5">
      <div className="flex items-center gap-3 rounded-2xl border border-[#f3c4d2] bg-gradient-to-r from-[#fcf1f4] to-white px-3 py-2.5 md:gap-4 md:px-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {b.image && <img src={b.image} alt="" className="hidden h-11 w-11 shrink-0 rounded-xl object-contain sm:block" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold leading-tight">{tx(b.title)}</p>
          {b.text && <p className="mt-0.5 hidden truncate text-[13px] text-ink/70 sm:block">{tx(b.text)}</p>}
        </div>
        {b.cta && <Link href={b.href || "/shop/"} className="inline-flex min-h-[38px] shrink-0 items-center rounded-full bg-ink px-4 text-[13px] font-semibold text-white hover:bg-black">{tx(b.cta)}</Link>}
        {appLink && <Link href={appLink.href} className="hidden min-h-[38px] shrink-0 items-center rounded-full border border-line bg-white px-3 text-[13px] font-semibold hover:border-ink md:inline-flex">{tx(appLink.label)}</Link>}
      </div>
      {tips.length > 0 && (
        <p className="mt-2 flex items-center gap-2 px-1 text-[13px] leading-snug text-ink/80">
          <span aria-hidden>💡</span>
          <span key={i} className="line-clamp-1 min-w-0 flex-1"><b className="me-1 text-brand-700">{tx("Tip")}</b>{tx(tips[i % tips.length])}</span>
          {tips.length > 1 && (
            <button onClick={() => setI((n) => n + 1)} aria-label={tx("Next tip")} className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-white hover:border-ink">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className="rtl-flip"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          )}
        </p>
      )}
    </div>
  );
}
