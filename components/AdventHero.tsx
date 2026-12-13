"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useT } from "@/lib/site-context";
import { ContestStrip } from "@/components/XmasContest";

// 1–24 December: the homepage main banner becomes the advent calendar, in the same look as /advent/
// (deep green, gold lettering, red and green doors with gold ribbon, today's door glowing).
// Opened doors and today's door open that door on /advent/; future doors stay wrapped.
// Layout "tree": the 24 doors stacked as a Christmas tree with a star on top. "grid": 6 × 4 like /advent/.
const TREE_ROWS = [1, 2, 3, 5, 6, 7]; // 24 doors

export function AdventHero({ day, title, layout = "tree" }: { day: number; title: string; layout?: "tree" | "grid" }) {
  const tx = useT();
  const row = useRef<HTMLDivElement>(null);
  // Grid on phones scrolls sideways: bring today's door to the middle.
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>("[data-today]");
    const box = row.current;
    if (el && box && box.scrollWidth > box.clientWidth) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
  }, []);
  const tree = layout === "tree";

  const door = (n: number, size: string) => {
    const open = n < day, today = n === day;
    const cls = `advent-door relative flex-none overflow-hidden rounded-xl border font-serif font-semibold ${size} ${today ? "border-[#e8c06a] text-white shadow-[0_0_24px_rgba(232,192,106,.55)]" : open ? "border-white/20 text-white/90" : "border-white/10 text-white/60"}`;
    const style: CSSProperties = { background: open ? "rgba(255,255,255,.07)" : n % 2 ? "linear-gradient(160deg,#b2283a,#7d1522)" : "linear-gradient(160deg,#245a44,#123528)" };
    const inner: ReactNode = (
      <>
        {!open && <span aria-hidden className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-gradient-to-b from-[#f7dc95] to-[#c99a3e] opacity-80 md:w-1.5" />}
        {!open && <span aria-hidden className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-gradient-to-r from-[#f7dc95] to-[#c99a3e] opacity-80 md:h-1.5" />}
        <span className="relative grid h-full place-items-center"><span className={`rounded-full px-1.5 ${!open ? "bg-black/30" : ""}`}>{n}</span></span>
        {today && <span className={`absolute bottom-0.5 left-0 right-0 text-center font-sans text-[7px] font-semibold uppercase tracking-widest md:text-xs ${tree ? "hidden md:block" : ""}`}>{tx("Today")}</span>}
      </>
    );
    return n <= day ? (
      <Link key={n} href={`/advent/?door=${n}`} data-today={today ? "" : undefined} aria-label={`${tx("Door")} ${n}`} className={`${cls} snap-center transition hover:-translate-y-0.5`} style={style}>{inner}</Link>
    ) : (
      <span key={n} aria-label={`${tx("Door")} ${n}: ${tx("Locked")}`} className={cls} style={style}>{inner}</span>
    );
  };

  let n = 0;
  const doors = tree ? (
    <div className="flex flex-col items-center gap-1 md:gap-2">
      <span aria-hidden className="advent-star text-2xl leading-none text-[#e8c06a] drop-shadow-[0_0_12px_rgba(232,192,106,.8)] md:text-4xl">★</span>
      {TREE_ROWS.map((w, r) => (
        <div key={r} className="flex gap-1 md:gap-2">{Array.from({ length: w }, () => door(++n, "h-[38px] w-[38px] text-sm md:h-14 md:w-14 md:text-xl"))}</div>
      ))}
      <span aria-hidden className="mt-0.5 h-4 w-8 rounded-sm bg-gradient-to-b from-[#7a5230] to-[#4e331c] md:h-5 md:w-10" />
    </div>
  ) : (
    <div ref={row} className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-6 md:gap-2.5 md:overflow-visible md:px-0">
      {Array.from({ length: 24 }, (_, i) => door(i + 1, "aspect-square w-16 text-xl md:w-auto md:text-2xl"))}
    </div>
  );

  const phoneButtons = (
        <div className="flex justify-center gap-3 md:hidden">
            <Link href={`/advent/?door=${day}`} className="rounded-full border border-[#e8c06a] bg-[#a32d2d] px-5 py-2.5 text-sm font-semibold">{tx("Open today's door")}</Link>
            <Link href="/shop/?sale=1" className="rounded-full border border-white/35 px-5 py-2.5 text-sm font-semibold">{tx("Shop all offers")}</Link>
          </div>
  );

  return (
    <section className="advent-hero relative overflow-hidden text-white" style={{ background: "radial-gradient(90% 90% at 30% 0%,#2c5d47 0%,#173d2f 50%,#0c2219 100%)" }}>
      {tree && <style>{`@keyframes advent-star{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.75;transform:scale(1.12)}}.advent-star{animation:advent-star 2.4s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.advent-star{animation:none}}`}</style>}
      <div className="container-x grid items-center gap-6 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-10 md:py-12">
        <div className="text-center md:text-start">
          {/* The page's main heading for search engines says what the shop is; the advent line is the visible title. */}
          <h1 className="sr-only">{tx("SuperYou: original beauty and parapharmacy in Lebanon")}</h1>
          <p className="text-xs uppercase tracking-[0.2em] text-[#e8c06a] md:tracking-[0.35em]">{tx("SuperYou advent calendar")} · 1–24 {tx("December")}</p>
          <h2 className="mt-3 font-serif text-3xl font-semibold leading-tight md:text-5xl">{tx(title)}</h2>
          <p className="mt-3 text-white/75">{tx("Door {n} is open: today's surprise is waiting.").replace("{n}", String(day))}</p>
          <ContestStrip />
          <div className="mt-5 hidden flex-wrap gap-3 md:flex">
            <Link href={`/advent/?door=${day}`} className="rounded-full border border-[#e8c06a] bg-[#a32d2d] px-6 py-3 text-sm font-semibold hover:bg-[#8a2323]">{tx("Open today's door")}</Link>
            <Link href="/shop/?sale=1" className="rounded-full border border-white/35 px-6 py-3 text-sm font-semibold hover:bg-white/10">{tx("Shop all offers")}</Link>
          </div>
        </div>
        {tree && phoneButtons}
        {doors}
        {!tree && phoneButtons}
      </div>
    </section>
  );
}

/** Home page during Advent (phones and desktop): one slim line instead of the full calendar, so products come first.
 *  The calendar itself and the bell contest live on /advent/ and /christmas/. */
export function AdventStrip({ day }: { day: number }) {
  const tx = useT();
  return (
    <section className="container-x pt-3" aria-label={tx("SuperYou advent calendar")}>
      <h1 className="sr-only">{tx("SuperYou: original beauty and parapharmacy in Lebanon")}</h1>
      <Link href={`/advent/?door=${day}`} className="flex items-center gap-3 rounded-2xl px-4 py-2.5 text-white shadow-sm" style={{ background: "linear-gradient(90deg,#173d2f,#2c5d47)" }}>
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#e8c06a]/70 bg-[#a32d2d] text-sm font-bold text-[#f7dc95]">{day}</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-[#e8c06a]">{tx("Advent calendar")}</span>
          <span className="block truncate text-sm font-semibold">{tx("Door {n} is open: today's surprise is waiting.").replace("{n}", String(day))}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-[#f7dc95]">{tx("Open")} →</span>
      </Link>
    </section>
  );
}
