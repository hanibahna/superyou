"use client";

import { useT } from "@/lib/site-context";

import Link from "next/link";
import { useEffect, useState } from "react";

type Door = { day: number; title: string; text: string; code: string; href: string; image: string; open: boolean };

export function Advent({ title, intro, doors, today, year, wa }: { title: string; intro: string; doors: Door[]; today: number; year: number; wa: string }) {
  const tx = useT();
  const [shown, setShown] = useState<Door | null>(null);
  // ?door=5 (from the homepage banner) opens that door straight away, if it is open.
  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get("door"));
    const d = doors.find((x) => x.day === n && x.open);
    if (d) setShown(d);
  }, [doors]);
  return (
    <div className="pb-16 text-white" style={{ background: "radial-gradient(90% 70% at 50% 0%,#2c5d47 0%,#173d2f 45%,#0c2219 100%)" }}>
      <div className="container-x py-12 text-center">
        <p className="text-xs uppercase tracking-[0.4em] text-[#e8c06a]">1–24 December {year}</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold md:text-6xl">{title}</h1>
        <p className="mx-auto mt-3 max-w-xl text-white/70">{intro}</p>
        {today === 0 && <p className="mt-4 text-sm text-white/60">{tx("The first door opens on 1 December. Sign up to be reminded on WhatsApp.")}</p>}
        {wa && (
          <div className="mt-6">
            <a
              href={`https://wa.me/${wa}?text=${encodeURIComponent("ADVENT 🎄 Send me the new door every morning")}`}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-6 py-3 font-semibold text-[#0b2a17] shadow-lg transition hover:brightness-105"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 fill-current"><path d="M12.04 2a9.9 9.9 0 0 0-8.5 15l-1.4 5 5.1-1.3A9.9 9.9 0 1 0 12.04 2Zm5.8 14.1c-.25.7-1.45 1.33-2 1.4-.5.07-1.15.1-1.85-.12-.43-.13-.98-.32-1.68-.62-2.96-1.28-4.9-4.27-5.04-4.47-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.6-.37.8-.37h.57c.18 0 .43-.07.67.5.25.6.85 2.06.92 2.21.08.15.13.32.03.52-.1.2-.15.32-.3.5l-.44.52c-.15.15-.3.31-.13.6.18.3.78 1.28 1.67 2.07 1.15 1.02 2.11 1.34 2.41 1.49.3.15.48.13.65-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.08.12.08.72-.17 1.42Z"/></svg>
              {tx("Get the new door on WhatsApp every morning")}
            </a>
            <p className="mt-2 text-xs text-white/55">{tx("Free. One message a day until 24 December. Reply STOP anytime.")}</p>
          </div>
        )}
      </div>
      <div className="container-x grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
        {doors.map((d) => (
          <button
            key={d.day}
            disabled={!d.open}
            onClick={() => setShown(d)}
            className={`group relative aspect-square overflow-hidden rounded-xl border font-serif text-3xl font-semibold transition ${d.open ? (d.day === today ? "border-[#e8c06a] text-white shadow-[0_0_30px_rgba(232,192,106,.45)] hover:-translate-y-0.5" : "border-white/20 text-white/90 hover:-translate-y-0.5") : "cursor-not-allowed border-white/10 text-white/35"}`}
            style={{ background: d.open && d.day !== today ? "rgba(255,255,255,.07)" : d.day % 2 ? "linear-gradient(160deg,#b2283a,#7d1522)" : "linear-gradient(160deg,#245a44,#123528)" }}
          >
            {/* a ribbon across each wrapped door */}
            {(!d.open || d.day === today) && <span aria-hidden className="absolute inset-y-0 left-1/2 w-2 -translate-x-1/2 bg-gradient-to-b from-[#f7dc95] to-[#c99a3e] opacity-80" />}
            {(!d.open || d.day === today) && <span aria-hidden className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 bg-gradient-to-r from-[#f7dc95] to-[#c99a3e] opacity-80" />}
            <span className="relative grid h-full place-items-center"><span className={`rounded-full px-2 ${!d.open || d.day === today ? "bg-black/30" : ""}`}>{d.day}</span></span>
            <span className="absolute bottom-2 left-0 right-0 font-sans text-[10px] font-semibold uppercase tracking-widest">{d.open ? (d.day === today ? tx("Today") : tx("Open")) : tx("Locked")}</span>
          </button>
        ))}
      </div>
      {shown && (
        <div className="fixed inset-0 z-[60] grid place-items-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShown(null)} />
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white text-ink">
            {shown.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shown.image} alt="" className="aspect-video w-full object-cover" />
            )}
            <div className="p-6 text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-[#a3202c]">Day {shown.day}</p>
              <h2 className="mt-1 text-2xl font-bold">{shown.title}</h2>
              {shown.text && <p className="mt-2 text-muted">{shown.text}</p>}
              {shown.code && <p className="mt-4 rounded-lg border-2 border-dashed border-ink py-3 font-mono text-xl font-bold tracking-widest">{shown.code}</p>}
              {shown.href && <Link href={shown.href} className="mt-5 block rounded-full bg-ink py-3 font-semibold text-white">{tx("Shop today's deal")}</Link>}
              <button onClick={() => setShown(null)} className="mt-3 text-sm text-muted underline">{tx("Close")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
