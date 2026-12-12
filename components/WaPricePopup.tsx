"use client";

// WhatsApp price launch pop-up (gamified): tap the gift → it bursts open and reveals "up to X% off" →
// name, email and WhatsApp number → the code goes to WhatsApp → type it → unlocked, applied to the bag.
// Shown only while the pricing scenario that holds the offer is live (Admin → Pricing scenarios).

import { useEffect, useRef, useState } from "react";
import { claimAutoOpen, mayAutoOpen } from "@/lib/popup-gate";
import { usePathname, useRouter } from "next/navigation";
import { useGrowth, useSettings, useT } from "@/lib/site-context";
import { freeOverText } from "@/lib/site";
import { useShop } from "@/lib/store";
import { celebrateLevel } from "./Celebrate";

type Stage = "gift" | "form" | "code" | "done";
const KEY = "sy:wap";
const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") as { at?: number; code?: string; expires?: string; done?: boolean }; } catch { return {}; } };
const put = (v: Record<string, unknown>) => { try { localStorage.setItem(KEY, JSON.stringify({ ...get(), ...v })); } catch { /* private mode */ } };

/** Anywhere on the site: window.dispatchEvent(new Event("waprice:open")) opens the pop-up. */
export const openWaPrice = () => window.dispatchEvent(new Event("waprice:open"));

export function WaPricePopup() {
  const wp = useGrowth().waPrice;
  const freeOver = useSettings().delivery.freeThreshold;
  const tx = useT();
  const path = usePathname();
  const router = useRouter();
  const { setCode, count } = useShop();
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("gift");
  const [upTo, setUpTo] = useState(0);
  const [opened, setOpened] = useState(false); // gift lid off
  const [shake, setShake] = useState(false);
  const [n, setN] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false); // opt-in for offers is never pre-ticked
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState<{ sent: boolean; rid: string; phoneEnd: string; waNumber: string } | null>(null);
  const [code, setCodeIn] = useState("");
  const [done, setDone] = useState<{ name: string; expires: string; code: string } | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const shown = useRef(false);
  const blocked = /^\/(checkout|order|pay|admin)/.test(path.replace(/^\/(ar|fr)(?=\/)/, ""));

  useEffect(() => { setUnlocked(!!get().done); }, []);
  useEffect(() => {
    if (!wp?.enabled) return;
    fetch("/api/waprice/").then((r) => r.json()).then((d) => setUpTo(d.upTo || 0)).catch(() => {});
  }, [wp?.enabled]);
  // Launch: opens by itself after a few seconds, at most every 3 days, never on checkout / order pages.
  useEffect(() => {
    if (!wp?.enabled || blocked) return;
    const s = get();
    // Link from the WhatsApp launch message (?wap=1): open right away.
    if (new URLSearchParams(window.location.search).has("wap") && !shown.current) { shown.current = true; put({ at: Date.now() }); setOpen(true); setStage(s.done ? "done" : "gift"); return; }
    if (s.done || (s.at && Date.now() - s.at < 3 * 864e5)) return;
    const t = window.setTimeout(() => { if (shown.current || !mayAutoOpen()) return; shown.current = true; claimAutoOpen("waprice"); put({ at: Date.now() }); setOpen(true); }, Math.max(0, wp.delaySeconds) * 1000);
    return () => window.clearTimeout(t);
  }, [wp?.enabled, wp?.delaySeconds, blocked]);
  useEffect(() => {
    const on = () => { setOpen(true); setStage(get().done ? "done" : "gift"); };
    window.addEventListener("waprice:open", on);
    return () => window.removeEventListener("waprice:open", on);
  }, []);
  // The big number counts up once the gift is open.
  useEffect(() => {
    if (!opened || !upTo) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 900); setN(Math.round(upTo * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [opened, upTo]);
  // While the shopper asks for the code inside WhatsApp, watch for our reply.
  useEffect(() => {
    if (stage !== "code" || !sent || sent.sent) return;
    const id = window.setInterval(() => {
      fetch(`/api/waprice/?rid=${sent.rid}`).then((r) => r.json()).then((d) => { if (d.sent) setSent((s) => (s ? { ...s, sent: true } : s)); }).catch(() => {});
    }, 3000);
    return () => window.clearInterval(id);
  }, [stage, sent]);

  if (!wp?.enabled) return null;

  const openGift = () => {
    if (opened || shake) return;
    setShake(true);
    window.setTimeout(() => { setShake(false); setOpened(true); celebrateLevel(3); }, 650);
  };
  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/waprice/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start", name, email, phone, consent }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(d.error || tx("Something went wrong, please try again"));
    setSent(d); setStage("code");
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/waprice/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "verify", code }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(d.error || tx("That code doesn't match. Check WhatsApp and try again."));
    setCode(d.code);
    put({ code: d.code, expires: d.expires, done: true });
    setUnlocked(true);
    setDone(d); setStage("done");
    celebrateLevel(4);
  }
  const close = () => setOpen(false);
  const waLink = sent ? `https://wa.me/${sent.waNumber}?text=${encodeURIComponent(`Hi SuperYou! Please send my WhatsApp price code WP-${sent.rid}`)}` : "#";
  const until = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long" }) : "");
  const input = "w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder-white/50 outline-none focus:border-[#e48aa9]";

  return (
    <>
      {!open && !blocked && (
        <button onClick={() => { setOpen(true); setStage(unlocked ? "done" : "gift"); }} className="wap-tab fixed bottom-20 start-4 z-30 flex items-center gap-2 rounded-full bg-ink px-4 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-lg md:bottom-5 md:start-5">
          <span className="wap-tab-gift" aria-hidden>🎁</span>{unlocked ? tx("WhatsApp price unlocked") : (wp.tabLabel.replace(/^🎁\s*/, "") || tx("WhatsApp price"))}
        </button>
      )}
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={wp.title}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={close} />
          <div className="wap-card relative w-full max-w-md overflow-hidden rounded-t-3xl bg-[#0d0b0e] p-6 pb-8 text-white shadow-2xl md:rounded-3xl md:p-8">
            <div className="wap-glow pointer-events-none absolute -inset-20" aria-hidden />
            <button onClick={close} aria-label={tx("Close")} className="absolute end-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-lg hover:bg-white/20">×</button>
            <div className="relative">
              <p className="inline-block rounded-full bg-gradient-to-r from-[#c0587a] to-[#e48aa9] px-3 py-1 text-xs font-bold uppercase tracking-[0.2em]">{tx("Launch offer")}</p>

              {stage === "gift" && (
                <div className="mt-4 text-center">
                  <h2 className="text-2xl font-black leading-tight md:text-3xl">{opened ? wp.title : tx("A gift is waiting for you")}</h2>
                  <button onClick={openGift} aria-label={tx("Open the gift")} className={`wap-gift relative mx-auto mt-6 block h-44 w-44 ${shake ? "wap-shake" : opened ? "" : "wap-bounce"}`} disabled={opened}>
                    {!opened ? (
                      <>
                        <span className="wap-lid absolute inset-x-3 top-6 h-10 rounded-lg bg-[#c0587a] shadow-lg" />
                        <span className="absolute inset-x-6 bottom-2 top-16 rounded-xl bg-[#e48aa9] shadow-lg" />
                        <span className="absolute bottom-2 left-1/2 top-6 w-5 -translate-x-1/2 bg-white/90" />
                        <span className="absolute left-1/2 top-1 h-7 w-16 -translate-x-1/2 text-3xl leading-none">🎀</span>
                        {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className="offer-spark absolute text-[#f6d365]" style={{ left: `${50 + 50 * Math.cos(i * 1.05)}%`, top: `${50 + 50 * Math.sin(i * 1.05)}%`, animationDelay: `${i * 0.25}s` }} aria-hidden>✦</span>)}
                      </>
                    ) : (
                      <span className="relative grid h-full w-full place-items-center">
                        <span className="offer-ring absolute h-44 w-44 rounded-full border-2 border-[#c0587a]" aria-hidden />
                        <span className="offer-ring absolute h-44 w-44 rounded-full border border-white/40" style={{ animationDelay: "0.8s" }} aria-hidden />
                        <span className="offer-pop">
                          {upTo > 0 && <span className="block text-xs font-bold uppercase tracking-[0.3em] text-white/70">{tx("up to")}</span>}
                          <span className="block text-6xl font-black tabular-nums">{upTo > 0 ? `${n}%` : "🎉"}</span>
                          <span className="block text-xs font-bold uppercase tracking-[0.25em] text-white/70">{tx("off")}</span>
                        </span>
                      </span>
                    )}
                  </button>
                  {!opened ? (
                    <p className="wap-hint mt-5 text-sm font-semibold text-white/80">👆 {tx("Tap the gift to open it")}</p>
                  ) : (
                    <div className="offer-pop mt-5">
                      <p className="text-sm text-white/80">{freeOverText(wp.text, freeOver)}</p>
                      <button onClick={() => setStage("form")} className="mt-5 w-full rounded-full bg-white py-3.5 text-sm font-black uppercase tracking-wider text-ink hover:bg-[#ffe3ec]">{tx("Unlock my WhatsApp price")} →</button>
                    </div>
                  )}
                </div>
              )}

              {stage === "form" && (
                <form onSubmit={start} className="mt-4 space-y-3">
                  <Steps at={1} />
                  <h2 className="text-2xl font-black">{tx("Where should we send your code?")}</h2>
                  <p className="text-sm text-white/70">{tx("Your code goes to your WhatsApp. All fields are required.")}</p>
                  <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={tx("Full name")} className={input} />
                  <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tx("Email")} className={input} />
                  <input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={tx("WhatsApp number, e.g. 70 123 456")} className={input} />
                  <label className="flex items-start gap-2 text-xs text-white/70">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-[#c0587a]" />
                    <span>{tx("Send me SuperYou offers and pharmacist tips on WhatsApp and email. I can reply STOP at any time.")}</span>
                  </label>
                  {err && <p className="rounded-lg bg-red-500/20 p-2 text-sm text-red-100">{err}</p>}
                  <button disabled={busy} className="w-full rounded-full bg-[#25d366] py-3.5 text-sm font-black uppercase tracking-wider text-ink disabled:opacity-60">{busy ? tx("Sending…") : `${tx("Send my code to WhatsApp")}`}</button>
                  <p className="text-center text-xs text-white/70">{tx("One order per customer · Free delivery over $100 · Code valid").replace(/\$\s?100\b/, `$${freeOver}`)} {wp.validDays} {tx("days")}</p>
                </form>
              )}

              {stage === "code" && sent && (
                <form onSubmit={verify} className="mt-4 space-y-3">
                  <Steps at={2} />
                  {sent.sent ? (
                    <>
                      <h2 className="text-2xl font-black">✓ {tx("Check your WhatsApp")}</h2>
                      <p className="text-sm text-white/70">{tx("We sent your code to the number ending")} {sent.phoneEnd}. {tx("Type it here:")}</p>
                    </>
                  ) : (
                    <>
                      <h2 className="text-2xl font-black">{tx("One tap to get your code")}</h2>
                      <p className="text-sm text-white/70">{tx("Send us the ready-made message on WhatsApp and your code comes straight back.")}</p>
                      <a href={waLink} target="_blank" rel="noopener" className="wap-pulse block w-full rounded-full bg-[#25d366] py-3.5 text-center text-sm font-black uppercase tracking-wider text-ink">💬 {tx("Get my code on WhatsApp")}</a>
                    </>
                  )}
                  <input value={code} onChange={(e) => setCodeIn(e.target.value.toUpperCase())} placeholder="SY123456" inputMode="text" autoComplete="one-time-code" className={`${input} text-center text-2xl font-black tracking-[0.3em]`} />
                  {err && <p className="rounded-lg bg-red-500/20 p-2 text-sm text-red-100">{err}</p>}
                  <button disabled={busy || code.length < 6} className="w-full rounded-full bg-white py-3.5 text-sm font-black uppercase tracking-wider text-ink disabled:opacity-50">{busy ? tx("Checking…") : tx("Unlock")}</button>
                  {sent.sent && <p className="text-center text-xs text-white/60">{tx("Didn't get it?")} <a href={waLink} target="_blank" rel="noopener" className="underline">{tx("Ask for it on WhatsApp")}</a></p>}
                </form>
              )}

              {stage === "done" && (
                <div className="mt-4 text-center">
                  <Steps at={3} />
                  <p className="offer-pop mt-2 text-6xl">🔓</p>
                  <h2 className="mt-2 text-2xl font-black">{done?.name ? `${tx("Unlocked")}, ${done.name}!` : tx("Your WhatsApp price is unlocked")}</h2>
                  <p className="mt-2 text-sm text-white/75">{tx("It's applied to your bag: every product in your next order at your WhatsApp price, free delivery over $100.")}{(done?.expires || get().expires) && ` ${tx("Valid until")} ${until(done?.expires || get().expires)}.`}</p>
                  <p className="mt-1 text-xs text-white/70">{tx("Your code")}: <b className="tracking-widest text-white">{done?.code || get().code}</b> · {tx("we also emailed you the details")}</p>
                  <button onClick={() => { close(); if (count > 0) router.push("/checkout/"); }} className="mt-5 w-full rounded-full bg-white py-3.5 text-sm font-black uppercase tracking-wider text-ink">{count > 0 ? tx("Go to checkout") : tx("Start shopping")} →</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Steps({ at }: { at: number }) {
  const tx = useT();
  const s = [tx("Your details"), tx("WhatsApp code"), tx("Unlocked")];
  return (
    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
      {s.map((l, i) => (
        <span key={l} className={`flex items-center gap-1 ${i + 1 <= at ? "text-white" : "text-white/35"}`}>
          <span className={`grid h-5 w-5 place-items-center rounded-full ${i + 1 < at ? "bg-[#25d366] text-ink" : i + 1 === at ? "bg-[#c0587a]" : "bg-white/15"}`}>{i + 1 < at ? "✓" : i + 1}</span>
          {l}{i < 2 && <span className="mx-1 text-white/30">—</span>}
        </span>
      ))}
    </div>
  );
}

/** Checkout / bag: a strip that offers the WhatsApp price when the shopper hasn't unlocked it yet. */
export function WaPriceBar() {
  const wp = useGrowth().waPrice;
  const tx = useT();
  const { code, setCode } = useShop();
  const [upTo, setUpTo] = useState(0);
  const [saved, setSaved] = useState<string | undefined>();
  useEffect(() => { setSaved(get().code); if (wp?.enabled) fetch("/api/waprice/").then((r) => r.json()).then((d) => setUpTo(d.upTo || 0)).catch(() => {}); }, [wp?.enabled]);
  if (!wp?.enabled) return null;
  const has = /^SY\d{6}$/i.test(code);
  if (has) return <div className="mb-4 rounded-2xl bg-[#e8f8ee] p-3 text-sm font-semibold text-[#0f5132]">✓ {tx("WhatsApp price applied to this order")} ({code})</div>;
  return (
    <div className="wap-bar mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink p-4 text-white">
      <p className="text-sm"><span className="me-1">🎁</span><b>{tx("Get your WhatsApp price on this order")}</b>{upTo > 0 && <> · {tx("up to")} {upTo}% {tx("off")}</>}</p>
      {saved ? (
        <button onClick={() => setCode(saved)} className="rounded-full bg-white px-4 py-2 text-xs font-black uppercase tracking-wider text-ink">{tx("Apply my code")}</button>
      ) : (
        <button onClick={openWaPrice} className="rounded-full bg-[#25d366] px-4 py-2 text-xs font-black uppercase tracking-wider text-ink">{tx("Get my code")}</button>
      )}
    </div>
  );
}
