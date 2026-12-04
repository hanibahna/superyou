"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/site-context";
import { musicPlaying, playTune, startMusic, stopMusic } from "@/lib/xmas-sound";
import { openCarolPlayer } from "@/components/CarolPlayer";
import type { XmasPublic } from "@/lib/xmas";

// "Make it dance": the homepage (or a Christmas card) dances to a Christmas jingle. Every tap is a new dance,
// a new tune and a new opening flourish. At the end, the shopper can send it as a Christmas card link.

export const ROUTINES = [
  { id: "bounce", name: "Jingle Bells bounce", tune: 0, intro: "sparkle" },
  { id: "sway", name: "Christmas waltz", tune: 1, intro: "snow" },
  { id: "spin", name: "Deck the Halls spin", tune: 2, intro: "gold" },
  { id: "wave", name: "Joyful wave", tune: 3, intro: "sparkle" },
  { id: "shake", name: "Sleigh-bell shake", tune: 4, intro: "snow" },
  { id: "glow", name: "Silent Night glow", tune: 5, intro: "gold" },
  { id: "bounce", name: "Herald angels hop", tune: 6, intro: "gold" },
  { id: "wave", name: "Good King Wenceslas march", tune: 7, intro: "snow" },
  { id: "spin", name: "Gloria spin", tune: 8, intro: "sparkle" },
  { id: "sway", name: "First Noel waltz", tune: 9, intro: "gold" },
  { id: "shake", name: "Good tidings shimmy", tune: 10, intro: "sparkle" },
] as const;

const CSS = `
.xd{--amp:1}
@media (min-width:768px){.xd{--amp:1.9}}
.xd .xd-sec,.xd .xd-card,.xd .xd-head{will-change:transform}
.xd .hdr-logo{animation:xd-pop var(--beat) ease-in-out infinite}
.xd .site-header .xmas-lights::before,.xd .site-header .xmas-lights::after{animation-duration:calc(var(--beat)*2)}
@keyframes xd-pop{0%,100%{transform:scale(1)}50%{transform:scale(calc(1 + .07*var(--amp)))}}
@keyframes xd-pulse{0%,100%{transform:scale(1) translateY(0)}50%{transform:scale(calc(1 + .012*var(--amp))) translateY(calc(-6px*var(--amp)))}}
.xd-bounce .xd-sec{animation:xd-bounce var(--beat) ease-in-out calc(var(--i)*var(--beat)/4) infinite}
@keyframes xd-bounce{0%,100%{transform:translateY(0)}40%{transform:translateY(calc(-14px*var(--amp)))}60%{transform:translateY(calc(2px*var(--amp)))}}
.xd-bounce .xd-card{animation:xd-hop var(--beat) cubic-bezier(.3,.6,.4,1) calc(var(--i)*var(--beat)/2) infinite}
@keyframes xd-hop{0%,100%{transform:translateY(0) scale(1)}30%{transform:translateY(calc(-18px*var(--amp))) scale(1.04) rotate(calc(-2deg*var(--amp)))}55%{transform:translateY(0) scale(.98,1.02)}}
.xd-bounce .xd-head{animation:xd-pop calc(var(--beat)*2) ease-in-out infinite}
.xd-sway .xd-sec{transform-origin:50% 100%;animation:xd-sway calc(var(--beat)*3) ease-in-out calc(var(--i)*var(--beat)*-.5) infinite}
@keyframes xd-sway{0%,100%{transform:rotate(calc(-1.3deg*var(--amp)))}50%{transform:rotate(calc(1.3deg*var(--amp)))}}
.xd-sway .xd-card{transform-origin:50% 90%;animation:xd-rock calc(var(--beat)*3) ease-in-out calc(var(--i)*var(--beat)*.5) infinite}
@keyframes xd-rock{0%,100%{transform:rotate(calc(-4deg*var(--amp))) translateY(0)}50%{transform:rotate(calc(4deg*var(--amp))) translateY(calc(-6px*var(--amp)))}}
.xd-sway .xd-head{animation:xd-pop calc(var(--beat)*3) ease-in-out infinite}
.xd-spin .xd-card{animation:xd-spin calc(var(--beat)*4) cubic-bezier(.5,0,.3,1) calc(var(--i)*var(--beat)) infinite}
@keyframes xd-spin{0%{transform:perspective(800px) rotateY(0)}35%,100%{transform:perspective(800px) rotateY(360deg)}}
.xd-spin .xd-head{animation:xd-pop var(--beat) ease-in-out infinite}
.xd-spin .xd-sec{animation:xd-pulse calc(var(--beat)*2) ease-in-out calc(var(--i)*var(--beat)/3) infinite}
.xd-wave .xd-sec{animation:xd-wave calc(var(--beat)*2) ease-in-out calc(var(--i)*var(--beat)/3) infinite}
@keyframes xd-wave{0%,100%{transform:translateX(0)}25%{transform:translateX(calc(-12px*var(--amp)))}75%{transform:translateX(calc(12px*var(--amp)))}}
.xd-wave .xd-card{animation:xd-ripple calc(var(--beat)*2) ease-in-out calc(var(--i)*var(--beat)/3) infinite}
@keyframes xd-ripple{0%,100%{transform:translateY(0)}50%{transform:translateY(calc(-16px*var(--amp)))}}
.xd-wave .xd-head{animation:xd-pop calc(var(--beat)*2) ease-in-out infinite}
.xd-shake .xd-sec{animation:xd-jiggle calc(var(--beat)/2) linear calc(var(--i)*-.07s) infinite}
@keyframes xd-jiggle{0%,100%{transform:translate(0,0) rotate(0)}25%{transform:translate(calc(-3px*var(--amp)),1px) rotate(calc(-.6deg*var(--amp)))}75%{transform:translate(calc(3px*var(--amp)),-1px) rotate(calc(.6deg*var(--amp)))}}
.xd-shake .xd-card{animation:xd-jiggle2 calc(var(--beat)/2) linear calc(var(--i)*-.05s) infinite}
@keyframes xd-jiggle2{0%,100%{transform:rotate(0)}25%{transform:rotate(calc(-3deg*var(--amp))) scale(1.03)}75%{transform:rotate(calc(3deg*var(--amp))) scale(1.03)}}
.xd-shake .xd-head{animation:xd-jiggle2 var(--beat) linear infinite}
.xd-glow .xd-card{animation:xd-glow calc(var(--beat)*3) ease-in-out calc(var(--i)*var(--beat)*.6) infinite}
@keyframes xd-glow{0%,100%{transform:scale(1) translateY(0);box-shadow:0 0 0 rgba(232,192,106,0)}50%{transform:scale(calc(1 + .03*var(--amp))) translateY(calc(-8px*var(--amp)));box-shadow:0 0 34px rgba(232,192,106,.65)}}
.xd-glow .xd-sec{animation:xd-pulse calc(var(--beat)*3) ease-in-out calc(var(--i)*var(--beat)/2) infinite}
.xd-glow .xd-head{animation:xd-shimmer calc(var(--beat)*3) ease-in-out infinite}
@keyframes xd-shimmer{0%,100%{text-shadow:none;transform:scale(1)}50%{text-shadow:0 0 18px rgba(232,192,106,.9);transform:scale(calc(1 + .04*var(--amp)))}}
.xd-settle .xd-sec,.xd-settle .xd-card,.xd-settle .xd-head{transition:transform .6s ease,box-shadow .6s ease}
@keyframes xd-fall{from{transform:translateY(-10vh) rotate(0)}to{transform:translateY(110vh) rotate(360deg)}}
@keyframes xd-flash{0%{opacity:0}25%{opacity:1}100%{opacity:0}}
@keyframes xd-in{from{opacity:0;transform:translateY(16px) scale(.98)}to{opacity:1;transform:none}}
.xd-modal{animation:xd-in .35s cubic-bezier(.2,.8,.3,1) both}
@keyframes xd-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
.xd-launch{animation:xd-bob 2.4s ease-in-out infinite}
`;

function burst(x: number, y: number, n = 28) {
  const glyphs = ["✦", "❄", "✧", "•", "❅"];
  for (let i = 0; i < n; i++) {
    const el = document.createElement("span");
    const g = glyphs[i % glyphs.length], gold = !"❄❅".includes(g);
    el.textContent = g;
    el.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:9999;pointer-events:none;font-size:${10 + Math.random() * 12}px;color:${gold ? "#e8c06a" : "#fffaf0"};text-shadow:0 0 6px ${gold ? "rgba(255,200,120,.9)" : "rgba(80,60,40,.4)"}`;
    document.body.appendChild(el);
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 180;
    el.animate([{ transform: "translate(-50%,-50%) scale(.3)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px),calc(-50% + ${Math.sin(a) * d + 60}px)) scale(1) rotate(${Math.random() * 300}deg)`, opacity: 0 }], { duration: 1200 + Math.random() * 700, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => el.remove();
  }
}
function intro(kind: string) {
  const W = window.innerWidth, H = window.innerHeight;
  if (kind === "sparkle") { burst(W / 2, H * 0.4, 40); setTimeout(() => burst(W * 0.25, H * 0.55, 20), 250); setTimeout(() => burst(W * 0.75, H * 0.55, 20), 450); }
  if (kind === "snow") for (let i = 0; i < 45; i++) {
    const el = document.createElement("span");
    el.textContent = i % 3 ? "❄" : "❅";
    el.style.cssText = `position:fixed;left:${Math.random() * 100}vw;top:0;z-index:9999;pointer-events:none;color:#fffaf0;text-shadow:0 0 5px rgba(80,60,40,.45);font-size:${12 + Math.random() * 18}px;animation:xd-fall ${2.2 + Math.random() * 2}s linear ${Math.random() * 1.2}s both`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }
  if (kind === "gold") {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;inset:0;z-index:9998;pointer-events:none;background:radial-gradient(circle at 50% 45%,rgba(255,214,140,.55),rgba(255,190,110,.15) 45%,transparent 70%);animation:xd-flash 1.2s ease both";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1300);
    burst(W / 2, H * 0.45, 30);
  }
}

/** Run dance i on the page (or inside root). Resolves when the jingle ends. */
export function dance(i: number, root?: Element | null): Promise<void> {
  const r = ROUTINES[i % ROUTINES.length];
  const html = document.documentElement;
  const resume = musicPlaying();
  if (resume) stopMusic();
  const { secs, beat } = playTune(r.tune);
  const scope = root ?? document.querySelector("main") ?? document.body;
  const near = (el: Element) => { const b = el.getBoundingClientRect(); return b.bottom > -300 && b.top < window.innerHeight + 300 && b.height < 2200; };
  const pick = (sel: string, cls: string, max: number) => [...scope.querySelectorAll(sel)].filter(near).slice(0, max).map((el, k) => { const e = el as HTMLElement; e.classList.add(cls); e.style.setProperty("--i", String(k)); return e; });
  const secsEls = root ? pick("[data-dance=sec]", "xd-sec", 20) : pick(":scope > *, :scope > * > section", "xd-sec", 20);
  // The advent calendar doors on the homepage banner dance too, one after the other.
  const doors = root ? [] : pick(".advent-door", "xd-card", 24);
  let cards = pick(root ? "[data-dance=card]" : ".pcard, .hero-card, .promo-tile", "xd-card", 36);
  // Not many cards in view (top of the homepage): buttons, chips and pictures dance too.
  if (!root && cards.length < 24) cards = [...cards, ...[...scope.querySelectorAll("a[class*=rounded], button[class*=rounded], img")].filter((el) => near(el) && !el.closest(".xd-card")).slice(0, 24 - cards.length).map((el, k) => { const e = el as HTMLElement; e.classList.add("xd-card"); e.style.setProperty("--i", String(cards.length + k)); if (getComputedStyle(e).display === "inline") e.style.display = "inline-block"; return e; })];
  const heads = pick(root ? "[data-dance=head]" : "h1, h2", "xd-head", 12);
  html.style.setProperty("--beat", `${beat}s`);
  html.classList.add("xd", `xd-${r.id}`);
  intro(r.intro);
  return new Promise((done) => setTimeout(() => {
    html.classList.add("xd-settle");
    html.classList.remove("xd", `xd-${r.id}`);
    burst(window.innerWidth / 2, window.innerHeight * 0.45, 34);
    setTimeout(() => {
      html.classList.remove("xd-settle");
      for (const e of [...secsEls, ...cards, ...doors, ...heads]) { e.classList.remove("xd-sec", "xd-card", "xd-head"); e.style.removeProperty("--i"); }
      if (resume) startMusic();
      done();
    }, 650);
  }, Math.max(3000, secs * 1000 + 200)));
}

export function DanceStyles() { return <style dangerouslySetInnerHTML={{ __html: CSS }} />; }

const NEVER = "xd-popup";
const MSGS = ["Merry Christmas and a happy new year!", "Wishing you a joyful Christmas full of love.", "Season's greetings and warm wishes for the year ahead."];

/** Builds the card link and the WhatsApp / email / copy buttons. */
function CardComposer({ routine, onClose }: { routine: number; onClose: () => void }) {
  const t = useT();
  const [to, setTo] = useState("");
  const [from, setFrom] = useState("");
  const [m, setM] = useState(0);
  const [copied, setCopied] = useState(false);
  const q = new URLSearchParams({ ...(to.trim() ? { to: to.trim().slice(0, 30) } : {}), ...(from.trim() ? { from: from.trim().slice(0, 30) } : {}), m: String(m), d: String(routine) });
  const link = typeof window !== "undefined" ? `${location.origin}/card/?${q}` : "";
  const text = `🎄 ${to.trim() ? `${to.trim()}, ` : ""}${t("I made you a dancing Christmas card! Open it here")}: ${link}`;
  const share = async () => { try { await navigator.share?.({ title: t("A Christmas card for you"), text, url: link }); } catch { /* closed */ } };
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={t("Send a Christmas card")}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="xd-modal relative w-full max-w-md overflow-hidden rounded-3xl text-[#fbf2df] shadow-2xl" style={{ background: "radial-gradient(120% 90% at 85% 0%,#2a5a45 0%,#163a2d 50%,#0d241b 100%)" }}>
        <div className="p-6">
          <p className="text-xs uppercase tracking-[0.3em] text-[#e8c06a]">{t("Christmas card")}</p>
          <h2 className="mt-1 font-serif text-2xl font-semibold">{t("Send this dance as a Christmas card")} 💌</h2>
          <p className="mt-1 text-sm text-white/70">{t("They open the link, tap, and the card dances to the same jingle.")}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <input value={to} onChange={(e) => setTo(e.target.value)} maxLength={30} placeholder={t("To (their name)")} className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder:text-white/40 outline-none focus:border-[#e8c06a]" />
            <input value={from} onChange={(e) => setFrom(e.target.value)} maxLength={30} placeholder={t("From (your name)")} className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white placeholder:text-white/40 outline-none focus:border-[#e8c06a]" />
          </div>
          <div className="mt-3 grid gap-1.5">
            {MSGS.map((msg, k) => (
              <button key={k} onClick={() => setM(k)} className={`rounded-xl border px-3 py-2 text-start text-sm ${m === k ? "border-[#e8c06a] bg-[#e8c06a]/15" : "border-white/10 bg-white/5"}`}>{t(msg)}</button>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="rounded-full bg-[#25D366] py-2.5 text-center text-sm font-bold text-white">WhatsApp</a>
            <a href={`mailto:?subject=${encodeURIComponent(t("A Christmas card for you") + " 🎄")}&body=${encodeURIComponent(text)}`} className="rounded-full bg-[#e8c06a] py-2.5 text-center text-sm font-bold text-[#1b2a22]">{t("Email")}</a>
            <button onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); }} className="rounded-full border border-white/30 py-2.5 text-sm font-semibold">{copied ? `✓ ${t("Link copied")}` : t("Copy link")}</button>
            {typeof navigator !== "undefined" && "share" in navigator ? <button onClick={share} className="rounded-full border border-white/30 py-2.5 text-sm font-semibold">{t("More…")}</button> : <a href={link} target="_blank" rel="noreferrer" className="rounded-full border border-white/30 py-2.5 text-center text-sm font-semibold">{t("Preview")}</a>}
          </div>
          <button onClick={onClose} className="mt-4 block w-full text-center text-sm text-white/60 underline">{t("Close")}</button>
        </div>
      </div>
    </div>
  );
}

/** Homepage & Christmas page: the "Make it dance" button, the first-visit pop-up, and the card at the end. */
export function DanceLauncher({ x }: { x: XmasPublic }) {
  const t = useT();
  const path = usePathname();
  const sp = useSearchParams();
  const here = path === "/" || path.startsWith("/christmas");
  const [popup, setPopup] = useState(false);
  const [never, setNever] = useState(false);
  const [busy, setBusy] = useState(false);
  const [after, setAfter] = useState<number | null>(null);
  const [card, setCard] = useState<number | null>(null);
  const last = useRef(-1);
  useEffect(() => {
    if (!here || !x.dance) return;
    if (sp.get("dance") === "1") { setPopup(true); return; }
    if (!x.dance.popup) return;
    try { if (localStorage.getItem(NEVER) === "never" || sessionStorage.getItem(NEVER)) return; } catch { return; }
    const id = setTimeout(() => setPopup(true), 6000);
    return () => clearTimeout(id);
  }, [here, x.dance, sp]);
  if (!x.dance || !here) return null;
  const closePopup = () => {
    setPopup(false);
    try { sessionStorage.setItem(NEVER, "1"); if (never) localStorage.setItem(NEVER, "never"); } catch { /* private mode */ }
  };
  const go = async () => {
    if (busy) return;
    closePopup(); setAfter(null);
    let i = Math.floor(Math.random() * ROUTINES.length);
    if (i === last.current) i = (i + 1 + Math.floor(Math.random() * (ROUTINES.length - 1))) % ROUTINES.length;
    last.current = i;
    setBusy(true);
    await dance(i);
    setBusy(false);
    setAfter(i);
  };
  return (
    <>
      <DanceStyles />
      <button onClick={go} disabled={busy} className="xd-launch fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] start-3 z-[38] flex items-center gap-2 rounded-full border border-[#e8c06a]/60 px-4 py-2.5 text-sm font-bold text-[#f7dc95] shadow-xl md:bottom-20 md:start-6" style={{ background: "linear-gradient(135deg,#1d4a37,#123528)" }} aria-label={t("Make the page dance to a Christmas jingle")}>
        <span aria-hidden>{busy ? "🎶" : "🎄"}</span>{busy ? t("Dancing…") : t("Make it dance")}
      </button>
      {popup && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={t("Make our page dance")}>
          <div className="absolute inset-0 bg-black/55" onClick={closePopup} />
          <div className="xd-modal relative w-full max-w-sm overflow-hidden rounded-3xl text-center text-[#fbf2df] shadow-2xl" style={{ background: "radial-gradient(120% 90% at 50% 0%,#2c5d47 0%,#173d2f 50%,#0c2219 100%)" }}>
            <div className="p-7">
              <div className="text-5xl" aria-hidden>🎄🎶</div>
              <h2 className="mt-3 font-serif text-3xl font-semibold">{t("Make our page dance?")}</h2>
              <p className="mt-2 text-sm text-white/75">{t("Tap and the whole page dances to a Christmas jingle. Every tap is a new dance and a new tune. Then send it to someone as a Christmas card.")}</p>
              <button onClick={go} className="mt-5 w-full rounded-full bg-[#e8c06a] py-3 font-bold text-[#1b2a22]">{t("Make it dance!")} ✨</button>
              {x.music !== "off" && (
                <button onClick={() => { closePopup(); startMusic(true); openCarolPlayer(); }} className="mt-2 w-full rounded-full border border-[#e8c06a]/60 py-3 text-sm font-semibold text-[#f7dc95] hover:bg-white/5">🎶 {t("Play our Christmas playlist")}</button>
              )}
              <button onClick={closePopup} className="mt-2 w-full rounded-full py-2 text-sm text-white/70">{t("Not now")}</button>
              <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 text-xs text-white/60">
                <input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} className="accent-[#e8c06a]" />{t("Don't show this again")}
              </label>
            </div>
          </div>
        </div>
      )}
      {after !== null && card === null && (
        <div className="xd-modal fixed inset-x-3 bottom-[calc(9rem+env(safe-area-inset-bottom))] z-[61] mx-auto max-w-sm rounded-2xl border border-[#e8c06a]/40 p-4 text-center text-[#fbf2df] shadow-2xl md:bottom-24" style={{ background: "linear-gradient(160deg,#1b4434,#0f2a20)" }}>
          <button onClick={() => setAfter(null)} aria-label={t("Close")} className="absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10">✕</button>
          <p className="text-xs uppercase tracking-[0.25em] text-[#e8c06a]">{t(ROUTINES[after].name)}</p>
          <p className="mt-1 font-serif text-xl font-semibold">{t("Send this dance as a Christmas card?")}</p>
          <div className="mt-3 flex justify-center gap-2">
            <button onClick={() => setCard(after)} className="rounded-full bg-[#e8c06a] px-4 py-2 text-sm font-bold text-[#1b2a22]">💌 {t("Make a card")}</button>
            <button onClick={go} className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold">{t("New dance")} 🎶</button>
          </div>
        </div>
      )}
      {card !== null && <CardComposer routine={card} onClose={() => { setCard(null); setAfter(null); }} />}
    </>
  );
}

/** The card someone was sent: tap to open, it dances, then the promo code and a link to shop. */
export function CardView({ to, from, msg, d, promo }: { to: string; from: string; msg: number; d: number; promo: XmasPublic["card"] }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"closed" | "dancing" | "done">("closed");
  const open = async () => {
    setState("dancing");
    await new Promise((r) => setTimeout(r, 50));
    await dance(d, ref.current);
    setState("done");
  };
  return (
    <div className="container-x py-8 md:py-12">
      <DanceStyles />
      <div ref={ref} className="relative mx-auto max-w-lg overflow-hidden rounded-[2rem] border border-[#e8c06a]/40 text-center text-[#fbf2df] shadow-2xl" style={{ background: "radial-gradient(120% 80% at 50% 0%,#2c5d47 0%,#173d2f 50%,#0c2219 100%)" }}>
        <div data-dance="sec" className="px-6 pb-8 pt-10">
          <p data-dance="head" className="text-xs uppercase tracking-[0.4em] text-[#e8c06a]">{t("A Christmas card")}</p>
          <h1 data-dance="head" className="mt-3 font-serif text-4xl font-semibold md:text-5xl">{t("Merry Christmas")}{to ? `, ${to}` : ""}!</h1>
          <div className="mt-6 flex items-end justify-center gap-3" aria-hidden>
            <span data-dance="card" className="inline-block text-5xl">🎁</span>
            <span data-dance="card" className="inline-block text-7xl">🎄</span>
            <span data-dance="card" className="inline-block text-5xl">🎁</span>
          </div>
          <p data-dance="card" className="mx-auto mt-6 max-w-sm font-serif text-xl italic text-[#f7dc95]">{t(MSGS[msg] ?? MSGS[0])}</p>
          {from && <p data-dance="card" className="mt-3 text-white/80">— {from}</p>}
          <div className="mt-6 flex justify-center gap-2" aria-hidden>
            {["🔔", "⭐", "❄️", "🕯️", "🔔"].map((e, k) => <span key={k} data-dance="card" className="inline-block text-2xl">{e}</span>)}
          </div>
        </div>
        {state === "closed" && (
          <button onClick={open} className="absolute inset-0 grid place-items-center bg-[#0c2219]/70 backdrop-blur-[2px]">
            <span className="xd-launch rounded-full bg-[#e8c06a] px-7 py-4 text-lg font-bold text-[#1b2a22] shadow-xl">▶ {t("Tap to open your card")}</span>
          </button>
        )}
      </div>
      {state !== "closed" && (
        <div className="xd-modal mx-auto mt-6 max-w-lg text-center">
          {promo ? (
            <div className="rounded-2xl border border-[#a3202c]/20 bg-[#fbf3ee] p-5">
              <p className="text-xs uppercase tracking-[0.3em] text-[#a3202c]">{t("A gift from SuperYou")}</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-ink">{t("Up to")} {promo.percent}% {t("extra off with code")} <span className="font-mono tracking-widest">{promo.code}</span></p>
              <p className="mt-1 text-xs text-muted">{promo.minSubtotal ? `${t("On orders over")} $${promo.minSubtotal}. ` : ""}{promo.endsAt ? `${t("Until")} ${new Date(`${promo.endsAt}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}. ` : ""}{t("Discounts stop at our minimum prices, so some items get less. One code per order.")} <Link href="/christmas/terms/" className="underline underline-offset-2">{t("Terms and conditions apply")}</Link></p>
              <Link href={`/christmas/?code=${promo.code}&utm_source=xmas-card&utm_medium=card`} className="mt-4 inline-block rounded-full bg-[#a3202c] px-6 py-3 text-sm font-bold text-white">{t("Shop Christmas gifts")} →</Link>
            </div>
          ) : (
            <Link href="/shop/?utm_source=xmas-card" className="inline-block rounded-full bg-ink px-6 py-3 text-sm font-bold text-white">{t("Visit SuperYou")} →</Link>
          )}
          <div className="mt-4 flex flex-wrap justify-center gap-3 text-sm">
            {state === "done" && <button onClick={open} className="rounded-full border border-ink/20 px-4 py-2 font-semibold">{t("Play it again")} 🎶</button>}
            <Link href="/?dance=1" className="rounded-full border border-ink/20 px-4 py-2 font-semibold">💌 {t("Make your own card")}</Link>
          </div>
        </div>
      )}
    </div>
  );
}
