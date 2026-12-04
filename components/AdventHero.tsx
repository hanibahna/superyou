"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/site-context";

// 1–24 December: the homepage main banner becomes the advent calendar, in the same look as /advent/
// (deep green, gold lettering, red and green doors with gold ribbon, today's door glowing).
// Opened doors and today's door open that door on /advent/; future doors stay wrapped.
export function AdventHero({ day, title }: { day: number; title: string }) {
  const tx = useT();
  const row = useRef<HTMLDivElement>(null);
  // On phones the doors scroll sideways: bring today's door to the middle.
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>("[data-today]");
    const box = row.current;
    if (el && box && box.scrollWidth > box.clientWidth) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
  }, []);
  const doors = Array.from({ length: 24 }, (_, i) => i + 1);
  return (
    <section className="advent-hero relative overflow-hidden text-white" style={{ background: "radial-gradient(90% 90% at 30% 0%,#2c5d47 0%,#173d2f 50%,#0c2219 100%)" }}>
      <div className="container-x grid items-center gap-6 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-10 md:py-12">
        <div className="text-center md:text-start">
          <p className="text-[11px] uppercase tracking-[0.35em] text-[#e8c06a]">{tx("SuperYou advent calendar")} · 1–24 {tx("December")}</p>
          <h1 className="mt-3 font-serif text-3xl font-semibold leading-tight md:text-5xl">{tx(title)}</h1>
          <p className="mt-3 text-white/75">{tx("Door {n} is open: today's surprise is waiting.").replace("{n}", String(day))}</p>
          <div className="mt-5 hidden flex-wrap gap-3 md:flex">
            <Link href={`/advent/?door=${day}`} className="rounded-full border border-[#e8c06a] bg-[#a32d2d] px-6 py-3 text-sm font-semibold hover:bg-[#8a2323]">{tx("Open today's door")}</Link>
            <Link href="/shop/?sale=1" className="rounded-full border border-white/35 px-6 py-3 text-sm font-semibold hover:bg-white/10">{tx("Shop all offers")}</Link>
          </div>
        </div>
        <div ref={row} className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-6 md:gap-2.5 md:overflow-visible md:px-0">
          {doors.map((n) => {
            const open = n < day, today = n === day;
            const cls = `advent-door relative aspect-square w-16 flex-none snap-center overflow-hidden rounded-xl border font-serif text-xl font-semibold md:w-auto md:text-2xl ${today ? "border-[#e8c06a] text-white shadow-[0_0_24px_rgba(232,192,106,.5)]" : open ? "border-white/20 text-white/90" : "border-white/10 text-white/40"}`;
            const style = { background: open ? "rgba(255,255,255,.07)" : n % 2 ? "linear-gradient(160deg,#b2283a,#7d1522)" : "linear-gradient(160deg,#245a44,#123528)" };
            const inner = (
              <>
                {!open && <span aria-hidden className="absolute inset-y-0 left-1/2 w-1.5 -translate-x-1/2 bg-gradient-to-b from-[#f7dc95] to-[#c99a3e] opacity-80" />}
                {!open && <span aria-hidden className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-gradient-to-r from-[#f7dc95] to-[#c99a3e] opacity-80" />}
                <span className="relative grid h-full place-items-center"><span className={`rounded-full px-1.5 ${!open ? "bg-black/30" : ""}`}>{n}</span></span>
                {today && <span className="absolute bottom-1 left-0 right-0 text-center font-sans text-[8px] font-semibold uppercase tracking-widest md:text-[9px]">{tx("Today")}</span>}
              </>
            );
            return n <= day ? (
              <Link key={n} href={`/advent/?door=${n}`} data-today={today ? "" : undefined} aria-label={`${tx("Door")} ${n}`} className={`${cls} transition hover:-translate-y-0.5`} style={style}>{inner}</Link>
            ) : (
              <span key={n} aria-label={`${tx("Door")} ${n}: ${tx("Locked")}`} className={cls} style={style}>{inner}</span>
            );
          })}
        </div>
        <div className="flex justify-center gap-3 md:hidden">
          <Link href={`/advent/?door=${day}`} className="rounded-full border border-[#e8c06a] bg-[#a32d2d] px-5 py-2.5 text-sm font-semibold">{tx("Open today's door")}</Link>
          <Link href="/shop/?sale=1" className="rounded-full border border-white/35 px-5 py-2.5 text-sm font-semibold">{tx("Shop all offers")}</Link>
        </div>
      </div>
    </section>
  );
}
