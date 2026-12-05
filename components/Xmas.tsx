"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/site-context";
import { useShop } from "@/lib/store";
import { HUNT_SPOTS, huntOffer, type SpotId, type XmasPublic } from "@/lib/xmas";
import { CarolPlayer, autoOpenCarolPlayer, openCarolPlayer } from "@/components/CarolPlayer";
import { chime, fanfare, jingle, musicPlaying, musicPref, setSound, soundOn, startMusic, stopMusic } from "@/lib/xmas-sound";

// Christmas mode on the shop: warm interactive snow, the Christmas strip, the gift hunt and add-to-bag sparkle.
// Everything here is off unless Admin → Christmas mode is on.

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const QUIET = /^\/(checkout|pay|order)(\/|$)/; // no snow while paying

// ── Snow ─────────────────────────────────────────────────────────────────────
// Soft warm-white flakes in three depths. The mouse breathes on them (they part around the cursor and drift
// with its movement), scrolling makes the near flakes rush past like you're walking through snow, and on phones
// a finger pushes them aside and tilting the phone (Android) blows them sideways. Golden bokeh lights float behind.

type Flake = { x: number; y: number; z: number; r: number; vx: number; vy: number; ph: number; sw: number };
type Bokeh = { x: number; y: number; r: number; a: number; vy: number; ph: number; hue: number };

function sprite(size: number, stops: [number, string][]) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return c;
}

export function Snow({ amount, interactive, glow }: { amount: "light" | "medium" | "heavy"; interactive: boolean; glow: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const path = usePathname();
  const quiet = QUIET.test(path);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || quiet) return;
    // Visitors who ask for less motion still get snow, but fewer, slower flakes that don't chase the mouse.
    const calm = reduced();
    const ctx = cv.getContext("2d", { alpha: true });
    if (!ctx) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const fine = window.matchMedia?.("(pointer: fine)").matches;
    let W = 0, H = 0;
    const resize = () => {
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = `${W}px`; cv.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const flakeImg = sprite(64, [[0, "rgba(255,252,246,1)"], [0.35, "rgba(255,248,236,.85)"], [0.7, "rgba(255,240,220,.18)"], [1, "rgba(255,240,220,0)"]]);
    const bokehImg = sprite(128, [[0, "rgba(255,214,150,.9)"], [0.55, "rgba(255,190,120,.35)"], [1, "rgba(255,180,110,0)"]]);
    const area = (W * H) / (1280 * 800);
    const base = amount === "light" ? 55 : amount === "heavy" ? 170 : 105;
    const N = Math.round(base * Math.min(1.4, Math.max(0.45, area)) * (fine ? 1 : 0.7) * (calm ? 0.45 : 1));
    const mk = (anyY: boolean): Flake => {
      const z = Math.random() ** 1.6 * 0.85 + 0.15; // most flakes far away, a few close
      return { x: Math.random() * W, y: anyY ? Math.random() * H : -10 - Math.random() * 40, z, r: 0.8 + z * 3.1, vx: 0, vy: (14 + z * 46) * (calm ? 0.4 : 1), ph: Math.random() * 6.28, sw: 0.4 + Math.random() * 0.9 };
    };
    const flakes: Flake[] = Array.from({ length: N }, () => mk(true));
    const bokeh: Bokeh[] = glow ? Array.from({ length: fine ? 7 : 4 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 40 + Math.random() * 80, a: 0.05 + Math.random() * 0.07, vy: -(3 + Math.random() * 6), ph: Math.random() * 6.28, hue: Math.random() })) : [];

    // Input
    const ptr = { x: -9999, y: -9999, vx: 0, on: false, glow: 0 };
    let wind = 0, windTarget = 0, tilt = 0, lastScroll = window.scrollY, scrollKick = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      ptr.vx = e.clientX - (ptr.on ? ptr.x : e.clientX);
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true;
      windTarget = Math.max(-60, Math.min(60, windTarget + ptr.vx * 0.6));
    };
    const onLeave = () => { ptr.on = false; };
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      ptr.vx = ptr.on ? t.clientX - ptr.x : 0;
      ptr.x = t.clientX; ptr.y = t.clientY; ptr.on = true;
      windTarget = Math.max(-60, Math.min(60, windTarget + ptr.vx * 0.5));
    };
    const onTouchEnd = () => { ptr.on = false; };
    const onScroll = () => { const y = window.scrollY; scrollKick += y - lastScroll; lastScroll = y; };
    const onTilt = (e: DeviceOrientationEvent) => { if (typeof e.gamma === "number") tilt = Math.max(-35, Math.min(35, e.gamma)) * 1.4; };
    if (interactive && !calm) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
      window.addEventListener("touchstart", onTouch, { passive: true });
      window.addEventListener("touchmove", onTouch, { passive: true });
      window.addEventListener("touchend", onTouchEnd, { passive: true });
      window.addEventListener("deviceorientation", onTilt, { passive: true });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resize);

    let raf = 0, last = performance.now(), t = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now; t += dt;
      windTarget *= 0.94;
      wind += (windTarget + tilt - wind) * Math.min(1, dt * 2.2);
      // Scroll: the page moves through the snow; near flakes move more (parallax).
      const sk = calm ? 0 : scrollKick; scrollKick = 0;
      ptr.glow += ((ptr.on && fine && glow ? 1 : 0) - ptr.glow) * Math.min(1, dt * 3);
      ctx.clearRect(0, 0, W, H);

      // Golden bokeh, far behind
      for (const b of bokeh) {
        b.y += b.vy * dt - sk * 0.08;
        b.x += Math.sin(t * 0.2 + b.ph) * 4 * dt + wind * 0.04 * dt;
        if (b.y < -b.r * 2) { b.y = H + b.r; b.x = Math.random() * W; }
        if (b.y > H + b.r * 2) b.y = -b.r;
        ctx.globalAlpha = b.a * (0.75 + 0.25 * Math.sin(t * 0.6 + b.ph));
        const s = b.r * 2;
        ctx.drawImage(bokehImg, b.x - b.r, b.y - b.r, s, s);
      }
      // A warm lantern glow follows the mouse
      if (ptr.glow > 0.01) {
        ctx.globalAlpha = 0.16 * ptr.glow;
        ctx.drawImage(bokehImg, ptr.x - 150, ptr.y - 150, 300, 300);
      }
      // Flakes
      const R = fine ? 130 : 110;
      for (const f of flakes) {
        f.ph += dt * f.sw;
        let ax = wind * f.z * 0.9;
        let ay = 0;
        if (ptr.on) {
          const dx = f.x - ptr.x, dy = f.y - ptr.y, d2 = dx * dx + dy * dy;
          if (d2 < R * R && d2 > 1) {
            const d = Math.sqrt(d2), k = (1 - d / R) ** 2 * 900 * (0.4 + f.z);
            ax += (dx / d) * k; ay += (dy / d) * k * 0.6;
          }
        }
        f.vx += ax * dt; f.vx *= 0.92;
        f.x += (f.vx + Math.sin(f.ph) * 12 * f.sw) * dt;
        f.y += (f.vy + ay * dt * 8) * dt - sk * (0.15 + f.z * 0.55);
        if (f.y > H + 12) { Object.assign(f, mk(false)); }
        else if (f.y < -50) { f.y = H + 8; f.x = Math.random() * W; }
        if (f.x > W + 12) f.x = -10; else if (f.x < -12) f.x = W + 10;
        ctx.globalAlpha = 0.28 + f.z * 0.62;
        const s = f.r * 2 * 2.2; // sprite has a soft halo
        ctx.drawImage(flakeImg, f.x - s / 2, f.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    };
    const start = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); };
    const vis = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    document.addEventListener("visibilitychange", vis);
    start();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("deviceorientation", onTilt);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [amount, interactive, glow, quiet]);
  if (quiet) return null;
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[35]" />;
}

// ── Add-to-bag sparkle ───────────────────────────────────────────────────────
function sparkle(x: number, y: number, sound = true) {
  if (sound) jingle();
  if (reduced()) return;
  const glyphs = ["❄", "✦", "❅", "•", "✧"];
  for (let i = 0; i < 22; i++) {
    const el = document.createElement("span");
    const g = glyphs[i % glyphs.length];
    const gold = g !== "❄" && g !== "❅";
    el.textContent = g;
    el.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:9999;pointer-events:none;font-size:${gold ? 8 + Math.random() * 8 : 11 + Math.random() * 9}px;line-height:1;color:${gold ? "#e8b860" : "#fffaf0"};text-shadow:${gold ? "0 0 6px rgba(255,200,120,.9)" : "0 0 4px rgba(120,80,60,.45)"}`;
    document.body.appendChild(el);
    const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 90;
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d - 40;
    el.animate([
      { transform: "translate(-50%,-50%) scale(.4) rotate(0)", opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(1) rotate(${Math.random() * 180}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx * 1.2}px),calc(-50% + ${dy + 90}px)) scale(.8) rotate(${Math.random() * 360}deg)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 600, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => el.remove();
  }
}

// ── Countdown ────────────────────────────────────────────────────────────────
/** Christmas morning in Beirut: 25 Dec 00:00 (UTC+2). */
function xmasAt(now: number) {
  const y = new Date(now + 2 * 3600e3).getUTCFullYear();
  const at = Date.UTC(y, 11, 24, 22);
  return now < at + 864e5 ? at : Date.UTC(y + 1, 11, 24, 22);
}
// 0 until the page runs in the browser, so server and browser draw the same first frame.
function useNow() {
  const [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  return now;
}
const pad = (n: number) => String(n).padStart(2, "0");
function parts(now: number) {
  const ms = Math.max(0, xmasAt(now) - now);
  return { d: Math.floor(ms / 864e5), h: Math.floor(ms / 36e5) % 24, m: Math.floor(ms / 6e4) % 60, s: Math.floor(ms / 1e3) % 60, today: ms === 0 };
}

/** Live countdown. "strip": one line; "big": the Christmas page; "band": homepage band. */
export function XmasCountdown({ variant = "big" }: { variant?: "strip" | "big" | "band" }) {
  const t = useT();
  const now = useNow();
  const p = now ? parts(now) : null;
  if (variant === "strip") {
    if (!p) return <span className="tabular-nums opacity-0">00d 00:00:00</span>;
    return p.today ? <span>🎄 {t("Merry Christmas!")}</span> : <span className="tabular-nums" aria-label={`${p.d} ${t("days to Christmas")}`}>🎄 {p.d}{t("d")} {pad(p.h)}:{pad(p.m)}:{pad(p.s)}</span>;
  }
  const cells: [number | null, string][] = [[p?.d ?? null, t("Days")], [p?.h ?? null, t("Hours")], [p?.m ?? null, t("Minutes")], [p?.s ?? null, t("Seconds")]];
  const big = variant === "big";
  if (p?.today) return <p className={`font-serif ${big ? "text-4xl md:text-5xl" : "text-2xl"} font-semibold text-[#f7dc95]`}>{t("Merry Christmas!")} 🎄</p>;
  return (
    <div className={`flex items-start justify-center ${big ? "gap-3 pb-7 md:gap-5" : "gap-2 pb-5 md:gap-3"}`} role="timer" aria-label={p ? `${p.d} ${t("days to Christmas")}` : undefined}>
      {cells.map(([v, label], i) => (
        <div key={label} className="flex items-start">
          <div className="relative text-center">
            <div className={`xmas-digit grid place-items-center rounded-xl border border-[#e8c06a]/35 bg-white/[0.06] font-serif font-semibold tabular-nums text-[#fbf2df] shadow-inner ${big ? "h-16 w-14 text-3xl md:h-24 md:w-20 md:text-5xl" : "h-11 w-11 text-xl md:h-12 md:w-12 md:text-2xl"}`}>
              <span key={v ?? -1} className="xmas-tick">{v === null ? "··" : pad(v)}</span>
            </div>
            <p className={`absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap uppercase tracking-[0.2em] text-[#e8c06a]/85 ${big ? "text-[10px] md:text-xs" : "text-[9px]"}`}>{label}</p>
          </div>
          {i < 3 && <span className={`px-0.5 font-serif text-[#e8c06a]/60 ${big ? "pt-4 text-2xl md:pt-6 md:text-4xl" : "pt-2 text-lg"}`}>:</span>}
        </div>
      ))}
    </div>
  );
}

/** Homepage band under the first hero. */
export function XmasBand({ x }: { x: XmasPublic }) {
  const t = useT();
  return (
    <section className="container-x my-6">
      <Link href="/christmas/" className="relative flex flex-col items-center justify-between gap-4 overflow-hidden rounded-2xl px-5 py-5 text-[#fbf2df] md:flex-row md:px-8" style={{ background: "radial-gradient(120% 140% at 0% 0%,#2a5a45 0%,#163a2d 50%,#0d241b 100%)" }}>
        <div className="text-center md:text-start">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#e8c06a]">{t("Christmas is coming")}</p>
          <p className="mt-1 font-serif text-2xl font-semibold">{t("Gifts for everyone on your list")}</p>
          {x.hunt && <p className="mt-1 text-sm text-white/70">🎁 {t("Find the")} {HUNT_SPOTS.length} {t("hidden gifts on our site and unwrap")} {t(huntOffer(x.hunt))}</p>}
        </div>
        {x.countdown && <XmasCountdown variant="band" />}
        <span className="rounded-full bg-[#e8c06a] px-5 py-2 text-sm font-bold text-[#1b2a22]">{t("Shop Christmas")} →</span>
      </Link>
    </section>
  );
}

// ── Strip ────────────────────────────────────────────────────────────────────
function useMusicOn() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(musicPlaying());
    const f = (e: Event) => setOn((e as CustomEvent<boolean>).detail);
    window.addEventListener("xmas-music", f);
    return () => window.removeEventListener("xmas-music", f);
  }, []);
  return on;
}

/** ♪ Christmas music on/off (remembered on this device). */
export function MusicButton({ className = "", label = false }: { className?: string; label?: boolean }) {
  const t = useT();
  const on = useMusicOn();
  const txt = on ? t("Christmas playlist") : t("Play Christmas music");
  // Starts the carols (if off) and opens the playlist: pause, skip, pick a carol, keep playing in the background.
  return (
    <button data-xmas-music onClick={() => { if (!on) startMusic(true); openCarolPlayer(); }} aria-pressed={on} aria-label={txt} title={txt} className={className}>
      {/* flips between a music note and a Christmas tree: this is the Christmas playlist */}
      <span className="xmas-flip relative inline-grid h-[1.2em] w-[1.2em] place-items-center" aria-hidden>
        <span className={`xmas-flip-a absolute ${on ? "" : "opacity-70"}`}>{on ? "♫" : "♪"}</span>
        <span className="xmas-flip-b absolute">🎄</span>
      </span>
      {label && <span className="ms-2">{on ? t("Music on") : t("Play Christmas music")}</span>}
    </button>
  );
}

function SoundButtons({ music, sound }: { music: boolean; sound: boolean }) {
  const t = useT();
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(soundOn());
    const f = (e: Event) => setOn((e as CustomEvent<boolean>).detail);
    window.addEventListener("xmas-sound", f);
    return () => window.removeEventListener("xmas-sound", f);
  }, []);
  return (
    <span className="flex shrink-0 items-center gap-1">
      {music && <MusicButton className="relative grid h-7 w-7 place-items-center rounded-full text-[15px] hover:bg-white/10" />}
      {sound && <button onClick={() => setSound(!on)} className="grid h-7 w-7 place-items-center rounded-full text-[13px] hover:bg-white/10" aria-label={on ? t("Mute Christmas sound effects") : t("Turn Christmas sound effects on")} title={on ? t("Mute Christmas sound effects") : t("Turn Christmas sound effects on")}>{on ? "🔔" : "🔕"}</button>}
    </span>
  );
}

export function XmasStrip({ x }: { x: XmasPublic }) {
  const t = useT();
  const [i, setI] = useState(0);
  const msgs = [
    `✦ ${t(x.strip || "Merry Christmas from SuperYou")} ✦`,
    ...(!x.countdown && x.daysToXmas > 1 ? [`${x.daysToXmas} ${t("days to Christmas")}`] : []),
    ...(x.hunt ? [`🎁 ${t("Find the")} ${HUNT_SPOTS.length} ${t("hidden gifts on our site and unwrap")} ${t(huntOffer(x.hunt))}`] : []),
    ...(x.advent ? [`${t("Open today's door in our advent calendar")} →`] : []),
  ];
  useEffect(() => {
    if (msgs.length < 2) return;
    const id = setInterval(() => setI((n) => n + 1), 4200);
    return () => clearInterval(id);
  }, [msgs.length]);
  const m = msgs[i % msgs.length];
  const href = x.advent && m.includes("advent") ? "/advent/" : "/christmas/";
  return (
    <div className="xmas-strip relative text-[#f6e7c8]" style={{ background: "linear-gradient(90deg,#123126,#1b4434 50%,#123126)" }}>
      <div className="container-x flex h-9 items-center gap-3 text-[12.5px] font-medium tracking-wide">
        {x.countdown && <Link href="/christmas/" className="shrink-0 text-[#f7dc95]"><XmasCountdown variant="strip" /></Link>}
        <Link href={href} className={`min-w-0 flex-1 text-center ${x.countdown ? "hidden sm:block" : ""}`}><span key={i} className="xmas-fade block truncate">{m}</span></Link>
        {x.countdown && <Link href={href} className="min-w-0 flex-1 truncate text-center sm:hidden"><span key={i} className="xmas-fade">{x.hunt ? `🎁 ${t("Gift hunt")}` : t("Christmas gifts")} →</span></Link>}
        {x.sound || x.music !== "off" ? <SoundButtons music={x.music !== "off"} sound={x.sound} /> : <span className="w-7" />}
      </div>
    </div>
  );
}

// ── Gift hunt ────────────────────────────────────────────────────────────────
const SPOT_POS: Record<SpotId, React.CSSProperties> = {
  home: { insetInlineEnd: "7%", top: "58%" },
  shop: { insetInlineStart: "4%", top: "62%" },
  product: { insetInlineStart: "4%", top: "42%" },
  scan: { insetInlineStart: "6%", top: "48%" },
  christmas: { insetInlineStart: "5%", top: "34%" },
};

function GiftBox({ size = 46 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs>
        <linearGradient id="xg-box" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c8323d" /><stop offset="1" stopColor="#8e1622" /></linearGradient>
        <linearGradient id="xg-rib" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f7dc95" /><stop offset="1" stopColor="#c99a3e" /></linearGradient>
      </defs>
      <ellipse cx="24" cy="44.5" rx="15" ry="2.2" fill="rgba(0,0,0,.18)" />
      <rect x="8" y="20" width="32" height="23" rx="2.5" fill="url(#xg-box)" />
      <rect x="6" y="15" width="36" height="8" rx="2" fill="#b02532" />
      <rect x="21" y="15" width="6" height="28" fill="url(#xg-rib)" />
      <path d="M24 15c-3-6-11-8-11-3 0 3 6 3 11 3zm0 0c3-6 11-8 11-3 0 3-6 3-11 3z" fill="url(#xg-rib)" stroke="#b88a35" strokeWidth=".6" />
      <circle cx="24" cy="15" r="2.4" fill="#e8c06a" />
    </svg>
  );
}

function useHunt(on: boolean) {
  const [found, setFound] = useState<SpotId[] | null>(null);
  useEffect(() => {
    if (!on) return;
    fetch("/api/xmas/hunt/", { cache: "no-store" }).then((r) => r.json()).then((j) => setFound(j.found ?? [])).catch(() => setFound([]));
    const sync = (e: Event) => setFound((e as CustomEvent<SpotId[]>).detail);
    window.addEventListener("xmas-hunt", sync);
    return () => window.removeEventListener("xmas-hunt", sync);
  }, [on]);
  const find = useCallback(async (spot: SpotId) => {
    const r = await fetch("/api/xmas/hunt/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spot }) }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (j?.found) { setFound(j.found); window.dispatchEvent(new CustomEvent("xmas-hunt", { detail: j.found })); }
    return (j?.found ?? null) as SpotId[] | null;
  }, []);
  return { found, find };
}

function HiddenGift({ x }: { x: XmasPublic }) {
  const t = useT();
  const path = usePathname();
  const { found, find } = useHunt(!!x.hunt);
  const spot = HUNT_SPOTS.find((s) => s.test(path));
  const [show, setShow] = useState(false);
  const [toast, setToast] = useState<{ n: number; next?: string } | null>(null);
  const [opening, setOpening] = useState(false);
  const here = spot && found && !found.includes(spot.id) ? spot.id : null;
  // The gift appears once the shopper has looked around a little: a bit of scrolling, or a few seconds.
  useEffect(() => {
    setShow(false);
    if (!here) return;
    const max = () => document.documentElement.scrollHeight - window.innerHeight;
    const check = () => { if (max() < 200 || window.scrollY > max() * 0.22) setShow(true); };
    const id = setTimeout(() => setShow(true), max() < 200 ? 2500 : 9000);
    window.addEventListener("scroll", check, { passive: true });
    return () => { clearTimeout(id); window.removeEventListener("scroll", check); };
  }, [here, path]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 7000); return () => clearTimeout(id); }, [toast]);
  if (!x.hunt) return null;
  const open = async (e: React.MouseEvent) => {
    if (!here || opening) return;
    setOpening(true);
    sparkle(e.clientX, e.clientY, false);
    const got = await find(here);
    setOpening(false);
    if (got) {
      if (got.length >= HUNT_SPOTS.length) fanfare(); else chime();
      const next = HUNT_SPOTS.find((s) => !got.includes(s.id));
      setToast({ n: got.length, next: next?.label });
    }
  };
  return (
    <>
      {here && show && (
        <button onClick={open} aria-label={t("You found a hidden Christmas gift! Tap to open it")} className="xmas-gift fixed z-[36] grid h-14 w-14 place-items-center" style={SPOT_POS[here]}>
          <span className="xmas-gift-glow absolute inset-0 rounded-full" aria-hidden />
          <span className="xmas-bob relative"><GiftBox /></span>
        </button>
      )}
      {toast && (
        <div role="status" className="fixed inset-x-3 bottom-20 z-[61] mx-auto max-w-sm rounded-2xl border border-[#e8c06a]/40 p-4 text-center text-[#fbf2df] shadow-2xl md:bottom-6" style={{ background: "linear-gradient(160deg,#1b4434,#0f2a20)" }}>
          <p className="text-xs uppercase tracking-[0.25em] text-[#e8c06a]">{t("Gift hunt")}</p>
          <p className="mt-1 text-lg font-bold">{toast.n >= HUNT_SPOTS.length ? t("You found every gift!") : `${t("Gift")} ${toast.n} ${t("of")} ${HUNT_SPOTS.length} ${t("found")} 🎁`}</p>
          {toast.n >= HUNT_SPOTS.length ? (
            <Link href="/christmas/#hunt" onClick={() => setToast(null)} className="mt-3 inline-block rounded-full bg-[#e8c06a] px-5 py-2 text-sm font-bold text-[#1b2a22]">{t("Unwrap your gift")} →</Link>
          ) : (
            toast.next && <p className="mt-1 text-sm text-white/75">{t("Next, look on")}: <b className="text-white">{t(toast.next)}</b></p>
          )}
        </div>
      )}
    </>
  );
}

/** Christmas page: the hunt card with the five places, progress and the code at the end. */
export function HuntPanel({ x }: { x: XmasPublic }) {
  const t = useT();
  const { found } = useHunt(!!x.hunt);
  const { setCode } = useShop();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [won, setWon] = useState<{ code: string; percent: number; minSubtotal: number; expires: string } | null>(null);
  const [sent, setSent] = useState<{ sent: boolean; rid: string; phoneEnd: string; waNumber: string } | null>(null);
  const [typed, setTyped] = useState("");
  const [applied, setApplied] = useState(false);
  if (!x.hunt) return null;
  const n = found?.length ?? 0, all = n >= HUNT_SPOTS.length;
  const post = async (body: object) => {
    setBusy(true); setErr("");
    const r = await fetch("/api/xmas/hunt/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Network error" };
    setBusy(false);
    return { ok: !!r?.ok, j };
  };
  // Step 1: the WhatsApp number. The code goes only to WhatsApp (that proves the number).
  const claim = async (e: React.FormEvent) => {
    e.preventDefault();
    const { ok, j } = await post({ phone });
    if (ok && j.rid) setSent(j); else setErr(j.error ?? t("Could not open the gift"));
  };
  // Step 2: the code from WhatsApp.
  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    const { ok, j } = await post({ check: typed });
    if (ok && j.code) { setWon(j); setCode(j.code); setApplied(true); fanfare(); } else setErr(j.error ?? t("That code didn't work"));
  };
  return (
    <section id="hunt" className="scroll-mt-28 overflow-hidden rounded-3xl border border-[#e8c06a]/30 text-[#fbf2df] shadow-xl" style={{ background: "radial-gradient(120% 90% at 85% 0%,#2a5a45 0%,#163a2d 45%,#0d241b 100%)" }}>
      <div className="grid gap-6 p-6 md:grid-cols-[1.1fr_1fr] md:p-10">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-[#e8c06a]">{t("Christmas gift hunt")}</p>
          <h2 className="mt-2 font-serif text-3xl font-semibold md:text-4xl">{t("Five gifts are hidden on our site")}</h2>
          <p className="mt-3 text-white/75">{t("Browse the pages below and keep an eye out for a little red gift box. Tap each one you find. Find all five to unwrap")} <b className="text-white">{t(huntOffer(x.hunt))}</b>{x.hunt.reward === "percent" && x.hunt.minSubtotal ? `, ${t("on orders over")} $${x.hunt.minSubtotal}` : ""}. {x.hunt.reward === "percent" ? t("Each item stops at its minimum price.") : t("Buy 3 products, get 3 samples.")}</p>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#c99a3e] to-[#f7dc95] transition-all duration-700" style={{ width: `${(n / HUNT_SPOTS.length) * 100}%` }} /></div>
          <p className="mt-2 text-sm text-white/70">{found ? `${n} ${t("of")} ${HUNT_SPOTS.length} ${t("found")}` : "…"}</p>
        </div>
        <ul className="grid gap-2">
          {HUNT_SPOTS.map((s) => {
            const got = !!found?.includes(s.id);
            return (
              <li key={s.id}>
                <Link href={s.href} className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm transition ${got ? "border-[#e8c06a]/50 bg-[#e8c06a]/10" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
                  <span className="flex items-center gap-3"><span className={got ? "" : "opacity-40 grayscale"}><GiftBox size={26} /></span>{t(s.label)}</span>
                  <span className={got ? "font-semibold text-[#e8c06a]" : "text-white/50"}>{got ? `✓ ${t("Found")}` : t("Look here")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {all && (
        <div className="border-t border-white/10 bg-black/15 p-6 md:px-10">
          {won ? (
            <div className="text-center">
              <p className="text-sm text-white/75">{t("Your Christmas gift")}: {won.percent > 0 ? `${t("up to")} ${won.percent}% ${t("extra off, on top of our sale prices")}` : t("a free sample with every product you buy")}{won.minSubtotal ? ` ${t("orders over")} $${won.minSubtotal}` : ""}, {t("one use, until")} {new Date(won.expires).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</p>
              <p className="mx-auto mt-3 max-w-xs rounded-xl border-2 border-dashed border-[#e8c06a] py-3 font-mono text-2xl font-bold tracking-[0.2em] text-[#f7dc95]">{won.code}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <button onClick={() => { setCode(won.code); setApplied(true); }} className="rounded-full bg-[#e8c06a] px-5 py-2 text-sm font-bold text-[#1b2a22]">{applied ? `✓ ${t("Added to your bag")}` : t("Apply to my bag")}</button>
                <button onClick={() => navigator.clipboard?.writeText(won.code)} className="rounded-full border border-white/30 px-5 py-2 text-sm">{t("Copy code")}</button>
              </div>
              <p className="mt-3 text-xs text-white/60">{t("One order, with the WhatsApp number we sent it to.")} {won.percent > 0 ? t("Some items are already at our lowest price and get less off.") : t("We add the samples to your order: one per product.")} <Link href="/christmas/terms/" className="underline underline-offset-2 hover:text-white">{t("Terms and conditions apply")}</Link></p>
            </div>
          ) : sent ? (
            <form onSubmit={check} className="mx-auto flex max-w-md flex-col gap-3 text-center">
              <p className="text-lg font-semibold">📲 {sent.sent ? `${t("We sent your Christmas code to your WhatsApp ending")} …${sent.phoneEnd}` : t("One tap to get your Christmas code on WhatsApp")}</p>
              {!sent.sent && <p className="text-sm text-white/70">{t("Tap the button: WhatsApp opens with a message ready. Send it and we reply with your code.")}</p>}
              <a href={`https://wa.me/${sent.waNumber}?text=${encodeURIComponent(`Hi SuperYou! Please send my Christmas gift code XM-${sent.rid}`)}`} target="_blank" rel="noopener" className={`mx-auto rounded-full px-5 py-2 text-sm font-bold ${sent.sent ? "border border-white/30 text-white/85" : "bg-[#25d366] text-white"}`}>{sent.sent ? t("Didn't get it? Get it on WhatsApp") : t("Get it on WhatsApp")}</a>
              <div className="flex gap-2">
                <input value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} required placeholder="XMAS-XXXXX" autoComplete="one-time-code" className="min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 font-mono tracking-widest text-white placeholder:text-white/35 outline-none focus:border-[#e8c06a]" />
                <button disabled={busy} className="rounded-full bg-[#e8c06a] px-5 font-bold text-[#1b2a22] disabled:opacity-60">{busy ? "…" : t("Apply to my bag")}</button>
              </div>
              <p className="text-xs text-white/55">{t("Your code works for one order, with this WhatsApp number.")} <Link href="/christmas/terms/" className="underline underline-offset-2">{t("Terms apply")}</Link></p>
              {err && <p className="text-sm text-[#ffb4a8]">{err}</p>}
              <button type="button" onClick={() => { setSent(null); setErr(""); }} className="text-xs text-white/50 underline">{t("Use another number")}</button>
            </form>
          ) : (
            <form onSubmit={claim} className="mx-auto flex max-w-md flex-col gap-3 text-center">
              <p className="text-lg font-semibold">🎉 {t("You found them all! Enter your WhatsApp number to unwrap your gift.")}</p>
              <div className="flex gap-2">
                <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required placeholder="70 123 456" className="min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-white placeholder:text-white/40 outline-none focus:border-[#e8c06a]" />
                <button disabled={busy} className="rounded-full bg-[#e8c06a] px-5 font-bold text-[#1b2a22] disabled:opacity-60">{busy ? "…" : t("Unwrap")}</button>
              </div>
              <p className="text-xs text-white/55">{t("We send your code to this WhatsApp number. One gift per person, one order.")}</p>
              {err && <p className="text-sm text-[#ffb4a8]">{err}</p>}
            </form>
          )}
        </div>
      )}
    </section>
  );
}

// ── Everything that floats over the shop ──────────────────────────────────────
export function XmasFx({ x }: { x: XmasPublic }) {
  const t = useT();
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.xmas = [x.wheel && "wheel", x.decor && "decor"].filter(Boolean).join(" ") || "on";
    if (x.sound) el.dataset.xmasSound = "1";
    return () => { delete el.dataset.xmas; delete el.dataset.xmasSound; };
  }, [x.wheel, x.decor, x.sound]);
  useEffect(() => {
    if (!x.cartBurst && !x.sound) return;
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.(".pcard .buy, .sp-roll");
      if (b) { if (x.cartBurst && e.clientX) sparkle(e.clientX, e.clientY); else jingle(); }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [x.cartBurst, x.sound]);
  // A Christmas card link (?code=MERRYXMAS): the card's code goes straight into the bag.
  const { setCode } = useShop();
  useEffect(() => {
    const c = new URLSearchParams(location.search).get("code")?.trim().toUpperCase();
    if (c && x.card && c === x.card.code) setCode(c);
  }, [x.card, setCode]);
  // Background carols: start softly on the shopper's first tap / click / key (browsers allow sound only then),
  // unless they turned the music off on this device before.
  // Music is on by default: try straight away (browsers that allow it play at once), otherwise on the first
  // tap / click / key anywhere, with a small hint until then.
  const [hint, setHint] = useState(false);
  // The playlist opens by itself once per visit (unless "Don't show this again"); a shared ?playlist=1 link always opens it.
  useEffect(() => {
    if (x.music === "off") return;
    const shared = new URLSearchParams(location.search).get("playlist") === "1";
    const id = setTimeout(() => autoOpenCarolPlayer(shared), shared ? 400 : 1800);
    return () => clearTimeout(id);
  }, [x.music]);
  useEffect(() => {
    // Music is off until the shopper presses play. Only someone who chose to play it before gets it back on the next visit.
    if (x.music === "off" || musicPref() !== "on") return;
    let done = false;
    const evs = ["pointerdown", "pointerup", "click", "keydown", "touchend"] as const;
    const off = () => evs.forEach((ev) => window.removeEventListener(ev, go, true));
    const go = (e: Event) => {
      if (done) return;
      if ((e.target as Element | null)?.closest?.("[data-xmas-music]")) { done = true; off(); setHint(false); return; } // the ♪ button handles itself
      if (musicPref() === "off" || musicPlaying()) { done = true; off(); setHint(false); return; }
      startMusic().then((ok) => { if (ok) { done = true; off(); setHint(false); } });
    };
    evs.forEach((ev) => window.addEventListener(ev, go, { capture: true, passive: true }));
    const t1 = setTimeout(() => startMusic().then((ok) => { if (ok) { done = true; off(); } }), 600);
    const t2 = setTimeout(() => setHint(false), 9000);
    return () => { off(); clearTimeout(t1); clearTimeout(t2); };
  }, [x.music]);
  return (
    <>
      {hint && (
        <div role="status" className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+3.2rem)] z-[62] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[#e8c06a]/50 px-4 py-2 text-[13px] text-[#fbf2df] shadow-xl" style={{ background: "linear-gradient(135deg,#1d4a37,#123528)" }}>
          <span className="xmas-note" aria-hidden>♫</span>{t("Tap anywhere for Christmas music")}
          <button data-xmas-music onClick={() => { startMusic(true); openCarolPlayer(); setHint(false); }} className="ms-1 font-semibold text-[#f7dc95] underline">{t("Playlist")}</button>
          <button data-xmas-music onClick={() => { stopMusic(true); setHint(false); }} className="ms-1 text-white/60 underline">{t("No thanks")}</button>
        </div>
      )}
      {!x.strip && x.music !== "off" && <MusicButton className="fixed bottom-24 start-3 z-[37] grid h-10 w-10 place-items-center rounded-full bg-[#123528] text-lg text-[#f7dc95] shadow-lg md:bottom-5 md:start-5" />}
      {x.music !== "off" && <CarolPlayer />}
      {x.snow && <Snow amount={x.snow.amount} interactive={x.snow.interactive} glow={x.snow.glow} />}
      <HiddenGift x={x} />
    </>
  );
}
