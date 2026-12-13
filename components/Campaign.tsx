"use client";

import { useT } from "@/lib/site-context";

// Sephora-style homepage blocks: campaign hero, promo cards, round category pictures, offers grid.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { imgUrl } from "@/lib/img";
import type { Tile } from "@/lib/site";
import { useSettings } from "@/lib/site-context";
import { useShop } from "@/lib/store";
import { ChevronLeft, ChevronRight } from "./Icons";
import { BfLogo } from "./BfLogo";

// width/height = the size asked for (square crops): the browser reserves the space before the picture arrives.
const Img = ({ src, w, className = "", eager = false, alt = "" }: { src: string; w: number; className?: string; eager?: boolean; alt?: string }) =>
  src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imgUrl(src, w)} alt={alt} width={w} height={w} decoding="async" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} className={className} />
  ) : (
    <span className={`block bg-brand-50 ${className}`} />
  );

function useCountdown(endsAt: string) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!endsAt) return;
    const end = new Date(endsAt).getTime();
    const tick = () => setLeft(Math.max(0, end - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [endsAt]);
  return left;
}

/** Campaign hero: black panel, huge headline, product collage, optional countdown. */
type HeroProduct = { id: string; slug: string; name: string; brand: string; price: number; compareAt?: number; size: string; variant?: string; image?: string; shape: "bottle" | "tube" | "jar" | "dropper" | "spray" | "box" | "tub"; color: string; inStock: boolean; variantCount?: number };

export function CampaignHero(p: { eyebrow: string; title: string; text: string; badge: string; cta: string; href: string; cta2: string; href2: string; endsAt: string; images: Tile[]; slider?: { enabled: boolean; interval: number }; products?: HeroProduct[]; video?: string; poster?: string; overlay?: number; live?: { day: number; days: number; startsAt: string; endsAt: string; daily: boolean }; heading?: "h1" | "h2" }) {
  const settings = useSettings();
  const tx = useT();
  const left = useCountdown(p.endsAt);
  const s = Math.floor((left ?? 0) / 1000);
  const parts = [["d", Math.floor(s / 86400)], ["h", Math.floor((s % 86400) / 3600)], ["m", Math.floor((s % 3600) / 60)], ["s", s % 60]] as const;
  const imgs = p.images.filter((t) => t.image).slice(0, 6);
  // Black Friday is on (Admin → Black Friday): the hero switches to its animated night look.
  const live = p.live;
  const progress = live && left !== null ? Math.min(100, Math.max(2, (1 - left / Math.max(1, Date.parse(live.endsAt) - Date.parse(live.startsAt))) * 100)) : 0;
  const lastDay = live && left !== null && left < 864e5;
  return (
    <section className={`bf-hero ${p.heading === "h2" ? "bf-second" : ""} ${p.video ? "has-video" : ""} ${live ? "bf-live" : ""} relative overflow-hidden bg-black text-white`}>
      {live && <><span className="bf-glow" aria-hidden /><span className="bf-sparkles" aria-hidden /></>}
      {p.video && <HeroVideo src={p.video} poster={p.poster} overlay={p.overlay ?? 50} />}
      <div className="container-x relative grid items-center gap-8 py-10 md:py-14 lg:grid-cols-[1fr_1.1fr]">
        <div>
          {live ? <BfLogo className="bf-logo h-20 w-auto text-white max-md:hidden md:h-24" /> : p.eyebrow && <p className="bf-eyebrow inline-block border border-white/40 px-3 py-1 text-xs font-bold uppercase tracking-[0.3em]">{p.eyebrow}</p>}
          {p.heading === "h2" ? <h2 className="bf-title mt-5 text-5xl font-black uppercase leading-[0.95] tracking-tight md:text-7xl">{highlight(p.title)}</h2> : <h1 className="bf-title mt-5 text-5xl font-black uppercase leading-[0.95] tracking-tight md:text-7xl">{highlight(p.title)}</h1>}
          {p.text && <p className="bf-text mt-4 max-w-md text-lg text-white/80">{p.text}</p>}
          {live && (
            <div className="bf-day mt-4 max-w-md">
              <div className="flex items-center justify-between gap-3 text-xs font-bold uppercase tracking-widest">
                <span className={lastDay ? "bf-blink text-sale" : ""}>{lastDay ? tx("Last day") : `${tx("Day")} ${live.day} / ${live.days}`}</span>
                {live.daily && <span className="text-white/70 max-md:hidden">{tx("A new deal unlocks every day")}</span>}
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="bf-bar h-full rounded-full" style={{ width: `${progress}%` }} /></div>
            </div>
          )}
          {p.endsAt && left !== null && left > 0 && (
            <div dir="ltr" className={`mt-6 flex items-end gap-2 ${live ? "max-md:hidden" : ""}`}>
              {parts.map(([k, v]) => (
                <div key={k} className="text-center">
                  <div key={live ? `${k}${v}` : k} className={`bf-count w-16 rounded bg-white/10 py-2 text-3xl font-bold tabular-nums ${live ? "bf-tick" : ""}`}>{String(v).padStart(2, "0")}</div>
                  <div className="mt-1 text-xs uppercase tracking-widest text-white/60">{{ d: tx("days"), h: tx("hours"), m: tx("mins"), s: tx("secs") }[k]}</div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-7 flex flex-wrap gap-3 max-md:mt-5 max-md:flex-nowrap max-md:gap-2">
            {p.cta && <Link href={p.href || "/shop/"} className="bf-cta1 rounded-full bg-white px-7 py-3.5 text-sm font-bold text-black hover:bg-brand-100">{p.cta}</Link>}
            {p.cta2 && <Link href={p.href2 || "/shop/"} className="bf-cta2 rounded-full border border-white/60 px-7 py-3.5 text-sm font-bold hover:bg-white/10">{p.cta2}</Link>}
          </div>
          <p className="bf-trust mt-5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
            <span>✓ {tx("Pay on delivery")}</span>
            {settings.delivery.freeThreshold > 0 && <span>✓ {tx("Free delivery over")} ${settings.delivery.freeThreshold}</span>}
            <span>✓ {tx("Free pharmacist advice")}</span>
          </p>
        </div>
        {p.slider?.enabled && (p.products?.length ?? 0) >= 4 ? (
          <HeroMarquee products={p.products!} seconds={p.slider.interval} first={p.heading === "h1"} />
        ) : imgs.length > 0 && (
          <HeroMarquee tiles={imgs} seconds={p.slider?.interval ?? 3.5} first={p.heading === "h1"} />
        )}
      </div>
      {p.badge && (
        <div className="bf-ticker overflow-hidden border-y border-white/15 bg-black py-2">
          <div className="marquee flex w-max gap-10 whitespace-nowrap text-sm font-bold uppercase tracking-[0.25em]">
            {/* The hero already sells the offer, so the ticker carries the trust promises. */}
            {Array.from({ length: 4 }).flatMap((_, i) => [
              tx("100% original products"),
              tx("Pay cash on delivery"),
              settings.delivery.freeThreshold > 0 ? `${tx("Free delivery over")} $${settings.delivery.freeThreshold}` : tx("Fast delivery all over Lebanon"),
              tx("Free pharmacist advice"),
            ].map((line, j) => <span key={`${i}-${j}`}>{line} <span className="text-sale">✦</span></span>))}
          </div>
        </div>
      )}
    </section>
  );
}

/** "Up to *70%* off" → the starred words in the rose accent colour. */
export function highlight(text: string) {
  return text.split(/(\*[^*]+\*)/g).map((part, i) => (part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <span key={i} className="text-sale">{part.slice(1, -1)}</span> : part));
}

/** Muted looping background video. Skipped (poster only) on data saver or "reduce motion". */
function HeroVideo({ src, poster, overlay }: { src: string; poster?: string; overlay: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [play, setPlay] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (nav.connection?.saveData || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPlay(true);
  }, []);
  const file = /\.(mp4|webm|mov)(\?|$)/i.test(src);
  return (
    <>
      {play && file ? (
        <video ref={ref} className="hero-video" src={src} poster={poster} autoPlay muted loop playsInline preload="metadata" aria-hidden />
      ) : poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="hero-video" />
      ) : null}
      <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${overlay / 100})` }} />
      {play && file && (
        <button
          onClick={() => { const v = ref.current; if (!v) return; if (v.paused) (v.play(), setPaused(false)); else (v.pause(), setPaused(true)); }}
          aria-label={paused ? "Play background video" : "Pause background video"}
          className="absolute bottom-14 end-4 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/20 text-sm text-white backdrop-blur hover:bg-white/30"
        >
          {paused ? "▶" : "❚❚"}
        </button>
      )}
    </>
  );
}

/** Two rows of products gliding slowly in opposite directions (top row to the left, bottom row to the right).
 *  A row pauses under the mouse; hovering a product shows "View" and "Add to bag" right on the picture. */
function HeroMarquee({ products, tiles, seconds, first = false }: { products?: HeroProduct[]; tiles?: Tile[]; seconds: number; first?: boolean /* top of the page: photos load first */ }) {
  const { add } = useShop();
  const tx = useT();
  const [added, setAdded] = useState("");
  const items: { key: string; href: string; image?: string; badge: string; title: string; price?: string; was?: string; product?: HeroProduct }[] = products
    ? products.filter((x) => x.image).map((x) => {
        const pct = x.compareAt && x.compareAt > x.price ? Math.round((1 - x.price / x.compareAt) * 100) : 0;
        return { key: x.id, href: `/products/${x.slug}/`, image: x.image, badge: pct ? `-${pct}%` : "", title: x.brand, price: `$${x.price.toFixed(2)}`, was: pct ? `$${x.compareAt!.toFixed(2)}` : undefined, product: x };
      })
    : (tiles ?? []).map((t, i) => ({ key: String(i), href: t.href || "/shop/", image: t.image, badge: t.badge, title: t.title }));
  if (!items.length) return null;
  const half = Math.ceil(items.length / 2);
  // Computers: two rows. Phones: one row with every product (the second row has no room there).
  const split = items.length >= 6;
  const rows: { list: typeof items; cls: string; start: number; reverse?: boolean }[] = split
    ? [{ list: items, cls: "md:hidden", start: 0 }, { list: items.slice(0, half), cls: "max-md:hidden", start: 0 }, { list: items.slice(half), cls: "mt-3 max-md:hidden", start: 0.5, reverse: true }]
    : [{ list: items, cls: "", start: 0 }];
  const buy = (p: HeroProduct, key: string) => { add(p); setAdded(key); window.setTimeout(() => setAdded((k) => (k === key ? "" : k)), 1800); };
  return (
    <div className="hero-marquee relative -mx-4 overflow-hidden md:mx-0">
      {rows.map(({ list: row, cls, start, reverse }, r) => (
        <SwipeRow key={r} seconds={Math.max(20, row.length * seconds * 1.8)} start={start} reverse={reverse} className={cls}>
          {[...row, ...row].map((t, i) => (
            <div key={`${t.key}-${i}`} aria-hidden={i >= row.length} className="hero-card group relative aspect-square w-40 shrink-0 overflow-hidden rounded-lg bg-white text-ink sm:w-48 lg:w-52">
              <Link href={t.href} tabIndex={i >= row.length ? -1 : 0} aria-label={[t.product ? `${t.product.brand} ${t.product.name}` : t.title, t.price].filter(Boolean).join(", ")} className="block h-full w-full">
                <Img eager={first && r <= 1 && i < 3} alt={i < row.length && t.product ? `${t.product.brand} ${t.product.name}` : ""} src={t.image ?? ""} w={420} className="h-full w-full object-contain p-4 pb-12 transition duration-500 group-hover:scale-105" />
              </Link>
              {t.badge && <span className="pointer-events-none absolute start-2 top-2 rounded bg-sale px-2 py-1 text-xs font-bold uppercase tracking-wide text-white">{t.badge}</span>}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2 pt-8 text-white">
                <div className="min-w-0 flex-1 text-xs leading-tight">
                  {t.product && <p className="hidden truncate text-xs text-white/80 sm:block">{t.product.brand}</p>}
                  <p className="line-clamp-1 font-semibold sm:line-clamp-2">{t.product ? t.product.name : t.title}</p>
                  {t.price && <p><b>{t.price}</b>{t.was && <span className="ms-1 text-white/60 line-through">{t.was}</span>}</p>}
                </div>
                {t.product && t.product.inStock && (t.product.variantCount ?? 1) <= 1 && (
                  <button onClick={() => buy(t.product!, t.key)} tabIndex={i >= row.length ? -1 : 0} aria-label={`Add ${t.product.name} to bag`} className="hero-add pointer-events-auto absolute end-2 top-2 hidden rounded-full bg-ink sm:block px-2.5 py-1 text-xs font-bold text-white shadow hover:opacity-90">{added === t.key ? "✓" : "+ Add"}</button>
                )}
              </div>
              {/* On a computer, hovering the picture shows what you can do with it */}
              <div className="hero-actions pointer-events-none absolute inset-x-0 top-0 bottom-[38%] flex flex-col items-center justify-center gap-2 px-3" aria-hidden>
                <Link href={t.href} tabIndex={-1} className="hero-act pointer-events-auto rounded-full bg-white/95 px-4 py-2 text-xs font-bold text-ink shadow-md ring-1 ring-black/10 hover:bg-white">👁 {tx("View product")}</Link>
                {t.product && t.product.inStock && ((t.product.variantCount ?? 1) <= 1 ? (
                  <button onClick={() => buy(t.product!, t.key)} tabIndex={-1} className="hero-act pointer-events-auto rounded-full bg-ink px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-black">{added === t.key ? `✓ ${tx("Added")}` : `🛍 ${tx("Add to bag")}`}</button>
                ) : (
                  <Link href={t.href} tabIndex={-1} className="hero-act pointer-events-auto rounded-full bg-ink px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-black">{tx("Choose options")}</Link>
                ))}
              </div>
            </div>
          ))}
        </SwipeRow>
      ))}
      {items.length > 4 && <ScrollHint count={items.length} />}
    </div>
  );
}

/** A row of offers that glides by itself, and that you can drag or flick with a finger (or trackpad):
 *  it pauses while you touch it, follows your swipe at your speed, and glides on again a moment after you let go.
 *  The items are doubled, so it loops without an end in both directions. */
function SwipeRow({ children, seconds, start = 0, reverse = false, className = "" }: { children: React.ReactNode; seconds: number; start?: number; reverse?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const boost = useRef({ dir: 0, until: 0 }); // arrows: hold to fast-forward, a tap jumps a few products
  const tx = useT();
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const off = document.documentElement.dataset.motion === "off";
    let raf = 0, last = 0, pos = 0, touching = false, hover = false, userAt = 0, mine = -1;
    let drag: { x: number; s: number; moved: boolean } | null = null;
    const half = () => el.scrollWidth / 2;
    const wrap = () => {
      const h = half();
      if (h <= 0) return;
      if (el.scrollLeft >= h) { el.scrollLeft -= h; pos = el.scrollLeft; mine = el.scrollLeft; if (drag) drag.s -= h; }
      else if (el.scrollLeft <= 0) { el.scrollLeft += h; pos = el.scrollLeft; mine = el.scrollLeft; if (drag) drag.s += h; }
    };
    const init = () => { pos = half() * start + 1; el.scrollLeft = pos; mine = el.scrollLeft; };
    init();
    const onScroll = () => {
      if (Math.abs(el.scrollLeft - mine) > 1.5) userAt = performance.now(); // moved by a finger or momentum, not by us
      wrap();
    };
    const down = () => { touching = true; userAt = performance.now(); };
    const up = () => { touching = false; userAt = performance.now(); };
    // Mouse: drag the row sideways like a phone swipe (a drag never opens the product under it)
    const mdown = (e: PointerEvent) => { if (e.pointerType !== "mouse" || e.button !== 0 || (e.target as HTMLElement).closest("button")) return; drag = { x: e.clientX, s: el.scrollLeft, moved: false }; };
    const mmove = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 4) { drag.moved = true; el.classList.add("dragging"); }
      if (drag.moved) { el.scrollLeft = drag.s - dx; userAt = performance.now(); }
    };
    const mup = () => { if (!drag) return; const moved = drag.moved; drag = null; el.classList.remove("dragging"); if (moved) { const stop = (ev: Event) => { ev.preventDefault(); ev.stopPropagation(); }; el.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => el.removeEventListener("click", stop, { capture: true }), 50); } };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = last ? Math.min(64, now - last) : 16; last = now;
      const b = boost.current;
      if (b.dir && (now < b.until || b.until === Infinity)) {
        pos = el.scrollLeft + b.dir * 1.1 * dt; // about 1,100 px a second
        el.scrollLeft = pos; mine = el.scrollLeft; userAt = 0; wrap();
        return;
      }
      if (b.dir && now >= b.until) b.dir = 0;
      // resume ~0.7 s after the last swipe or flick has settled
      // "Reduce motion" on the device: still glide, at half the speed. Admin → motion off: stand still.
      if (off || touching || hover || drag || now - userAt < 700) { pos = el.scrollLeft; return; }
      pos += (reverse ? -1 : 1) * (half() / (seconds * 1000)) * dt * (reduce ? 0.5 : 1);
      el.scrollLeft = pos;
      mine = el.scrollLeft;
      wrap();
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchend", up, { passive: true });
    el.addEventListener("touchcancel", up, { passive: true });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerdown", mdown);
    window.addEventListener("pointermove", mmove);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointerup", mup);
    el.addEventListener("wheel", () => { userAt = performance.now(); }, { passive: true });
    el.parentElement?.addEventListener("mouseenter", () => { hover = true; });
    el.parentElement?.addEventListener("mouseleave", () => { hover = false; mup(); });
    window.addEventListener("resize", init);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointerup", up); window.removeEventListener("pointerup", mup); window.removeEventListener("pointermove", mmove); window.removeEventListener("resize", init); el.removeEventListener("scroll", onScroll); };
  }, [seconds, start, reverse]);
  // Arrows: a tap jumps about two products, holding fast-forwards until you let go
  const press = (dir: number) => (e: React.PointerEvent) => { e.preventDefault(); boost.current = { dir, until: Infinity }; window.dispatchEvent(new Event("hero-scrolled")); };
  const release = () => { const b = boost.current; if (b.until === Infinity) b.until = performance.now() + 260; };
  const arrow = (dir: number) => (
    <button
      type="button" aria-label={tx(dir < 0 ? "Previous" : "Next")} tabIndex={-1}
      onPointerDown={press(dir)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} onContextMenu={(e) => e.preventDefault()}
      className={`hero-arrow absolute top-1/2 z-10 -translate-y-1/2 ${dir < 0 ? "left-1" : "right-1"} grid h-10 w-10 place-items-center rounded-full bg-white/95 text-ink shadow-md ring-1 ring-black/10 hover:bg-white`}
    >{dir < 0 ? <ChevronLeft /> : <ChevronRight />}</button>
  );
  return (
    <div className={`hero-rowwrap relative ${className}`}>
      <div ref={box} dir="ltr" className="hero-row no-scrollbar overflow-x-auto overscroll-x-contain" style={{ WebkitOverflowScrolling: "touch", touchAction: "pan-x pan-y" }}>
        <div className="flex w-max gap-3">{children}</div>
      </div>
      {arrow(-1)}{arrow(1)}
    </div>
  );
}

/** Under the rows: a small animated hint that the products can be moved by hand — hides once the shopper has. */
function ScrollHint({ count }: { count: number }) {
  const tx = useT();
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { if (sessionStorage.getItem("hero-hint")) return; } catch {}
    setShow(true);
    const hide = () => { setShow(false); try { sessionStorage.setItem("hero-hint", "1"); } catch {} };
    const rows = document.querySelectorAll(".hero-row");
    const once = { once: true, passive: true } as const;
    rows.forEach((r) => { r.addEventListener("touchstart", hide, once); r.addEventListener("wheel", hide, once); r.addEventListener("pointerdown", hide, once); });
    window.addEventListener("hero-scrolled", hide, { once: true });
    return () => window.removeEventListener("hero-scrolled", hide);
  }, []);
  if (!show) return null;
  return (
    <div className="hero-hint pointer-events-none mt-3 flex items-center justify-center gap-2 text-xs font-semibold" aria-hidden>
      <span className="hint-l">‹‹</span>
      <span className="hint-touch">{tx("Swipe to see all")} {count} {tx("products")}</span>
      <span className="hint-mouse">{tx("Drag, or hold the arrows to go faster:")} {count} {tx("products")}</span>
      <span className="hint-r">››</span>
    </div>
  );
}

function Scroller({ children, label }: { children: React.ReactNode; label: string }) {
  const tx = useT();
  const ref = useRef<HTMLDivElement>(null);
  const by = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="relative">
      <div ref={ref} className="bleed no-scrollbar flex snap-x gap-3 overflow-x-auto pb-1 md:gap-4" aria-label={label}>{children}</div>
      <button onClick={() => by(-1)} aria-label={tx("Previous")} className="absolute -left-4 top-1/3 hidden h-10 w-10 place-items-center rounded-full bg-white shadow-md hover:bg-brand-50 md:grid"><ChevronLeft /></button>
      <button onClick={() => by(1)} aria-label={tx("Next")} className="absolute -right-4 top-1/3 hidden h-10 w-10 place-items-center rounded-full bg-white shadow-md hover:bg-brand-50 md:grid"><ChevronRight /></button>
    </div>
  );
}

/** Promo cards (Sephora's homepage carousel of coloured cards). */
export function PromoTiles({ eyebrow, title, items }: { eyebrow: string; title: string; items: Tile[] }) {
  return (
    <section className="hsec container-x pt-6">
      {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">{eyebrow}</p>}
      {title && <h2 className="mb-4 text-2xl font-bold">{title}</h2>}
      <Scroller label={title || "Promotions"}>
        {items.map((t, i) => (
          <Link key={i} href={t.href || "/shop/"} className="promo-tile group w-[78%] shrink-0 snap-start overflow-hidden rounded-lg sm:w-[45%] lg:w-[calc(25%-12px)]" style={{ background: t.bg || "#f5f0eb" }}>
            <div className="relative aspect-[4/3]">
              <Img src={t.image} w={600} className="absolute inset-0 h-full w-full object-contain p-6 mix-blend-multiply transition duration-500 group-hover:scale-105" />
              {t.badge && <span className="absolute left-3 top-3 rounded bg-black px-2 py-1 text-xs font-bold uppercase tracking-wider text-white">{t.badge}</span>}
            </div>
            <div className="px-4 pb-5 pt-1">
              <p className="text-lg font-bold leading-snug">{t.title}</p>
              {t.text && <p className="mt-1 text-sm text-ink/75">{t.text}</p>}
              {t.cta && <p className="mt-3 text-sm font-bold underline-offset-4 group-hover:underline">{t.cta} ▸</p>}
            </div>
          </Link>
        ))}
      </Scroller>
    </section>
  );
}

/** Round category pictures. */
export function Circles({ title, items }: { title: string; items: Tile[] }) {
  return (
    <section className="hsec container-x py-8">
      {title && <h2 className="mb-5 text-2xl font-bold">{title}</h2>}
      <div className="no-scrollbar flex gap-5 overflow-x-auto pb-2 lg:grid lg:grid-cols-[repeat(auto-fit,minmax(92px,1fr))] lg:gap-3 lg:overflow-visible">
        {items.map((t, i) => (
          <Link key={i} href={t.href || "/shop/"} className="group w-24 shrink-0 text-center lg:w-auto">
            <span className="circle-pic mx-auto block aspect-square w-full max-w-[120px] overflow-hidden rounded-full border border-line" style={{ background: t.bg || "#f6f6f6" }}>
              <Img src={t.image} w={300} className="h-full w-full object-contain p-4 mix-blend-multiply transition duration-300 group-hover:scale-110" />
            </span>
            <span className="circle-label mt-2 block text-sm font-semibold group-hover:underline">{t.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Offers grid (picture + bold title + details + link). */
export function OffersGrid({ eyebrow, title, items }: { eyebrow: string; title: string; items: Tile[] }) {
  return (
    <section className="hsec container-x py-8">
      {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-600">{eyebrow}</p>}
      {title && <h2 className="mb-5 text-2xl font-bold">{title}</h2>}
      <div className={`grid gap-4 sm:grid-cols-2 ${items.length % 4 === 0 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {items.map((t, i) => (
          <Link key={i} href={t.href || "/shop/"} className={`offer-tile group flex gap-4 rounded-lg border border-line bg-white p-4 transition hover:shadow-md ${items.length % 4 === 0 ? "lg:flex-col" : ""}`}>
            <span className={`relative block h-28 w-28 shrink-0 overflow-hidden rounded ${items.length % 4 === 0 ? "lg:h-40 lg:w-full" : ""}`} style={{ background: t.bg || "#f6f6f6" }}>
              <Img src={t.image} w={280} className="h-full w-full object-contain p-2 mix-blend-multiply" />
            </span>
            <span className="flex min-w-0 flex-col">
              {t.badge && <span className="mb-1 w-fit rounded bg-sale px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider text-white">{t.badge}</span>}
              <span className="font-bold leading-snug">{t.title}</span>
              {t.text && <span className="mt-1 text-sm text-muted">{t.text}</span>}
              {t.cta && <span className="mt-auto pt-2 text-sm font-bold group-hover:underline">{t.cta} ▸</span>}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
