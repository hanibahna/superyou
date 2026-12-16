"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { art } from "@/lib/xmas-art";
import type { XmasPublic } from "@/lib/xmas";
import { useT } from "@/lib/site-context";
import { trackEvent } from "@/lib/track";

// Daily bell contest card: how to play, today's top 10, joining with an email (or WhatsApp) code, and playing a try.
// The show itself is run by the launcher (play), so this card only talks to /api/xmas/contest.

type Board = {
  on: boolean; day: string; carol: string; seconds: number; tries: number;
  top: { name: string; bells: number; me: boolean }[];
  yesterday: { name: string; bells: number } | null;
  me: { mail?: boolean; name: string; left: number; best: number | null; rank: number | null; won: { day: string; bells: number } | null } | null;
};
type Played = { completed: boolean; bells: number; total: number; hits: number[] };
type Result = { bells: number; best: number; rank: number | null; left: number } | { practice: true; bells: number } | { error: string };

const BG = { background: "radial-gradient(120% 90% at 50% 0%,#2c5d47 0%,#173d2f 50%,#0c2219 100%)" };
const input = "mt-1 w-full rounded-xl border border-white/20 bg-[#123528] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e8c06a]";

export function ContestCard({ x, titles, onClose, play, watch }: {
  x: XmasPublic;
  titles: Record<string, string>; // carol id → title
  onClose: () => void;
  watch?: () => void; // the full show with any carol, outside the contest
  play: (carol: string, forPrize: boolean) => Promise<Played | null>;
}) {
  const t = useT();
  const [b, setB] = useState<Board | null>(null);
  const [step, setStep] = useState<"home" | "join" | "code">("home");
  const [form, setForm] = useState({ name: "", phone: "", email: "", consent: false, remind: false });
  const [via, setVia] = useState<"email" | "whatsapp">("email");
  const [contact, setContact] = useState("");
  const [sent, setSent] = useState<{ rid: string; sent: boolean; via?: "email" | "whatsapp"; phoneEnd: string; waNumber: string } | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [wait, setWait] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [hidden, setHidden] = useState(false);

  const load = useCallback(() => fetch("/api/xmas/contest/", { cache: "no-store" }).then((r) => r.json()).then(setB).catch(() => setErr(t("Couldn't load the scoreboard. Try again."))), [t]);
  useEffect(() => { load(); }, [load]);

  const post = async (body: unknown) => {
    setErr(""); setWait(true);
    try {
      const r = await fetch("/api/xmas/contest/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(d.error || t("Something went wrong. Try again.")); return null; }
      return d;
    } finally { setWait(false); }
  };

  const join = async () => {
    const d = await post({ join: via === "email" ? { name: form.name, email: form.email, consent: form.consent } : { name: form.name, phone: form.phone, consent: form.consent, remind: form.remind } });
    if (d) { setSent(d); setStep("code"); trackEvent("xmas_contest_join", {}); }
  };
  const verify = async () => {
    const d = await post({ verify: { rid: sent?.rid ?? "", code: code.trim() } });
    if (d) { setStep("home"); setCode(""); trackEvent("xmas_contest_verified", {}); load(); }
  };
  const playForPrize = async () => {
    const d = await post({ start: true });
    if (!d) return;
    setResult(null); setHidden(true);
    trackEvent("xmas_contest_try", { carol: d.carol });
    const res = await play(d.carol, true);
    setHidden(false);
    if (!res) { setResult({ error: t("The try didn't start. Please try again.") }); load(); return; }
    if (!res.completed) { setResult({ error: t("You stopped before the end, so this try doesn't count.") }); load(); return; }
    const f = await post({ finish: { id: d.id, rung: res.bells, total: res.total, taps: res.hits } });
    setResult(f ?? { error: t("This score couldn't be saved.") });
    if (f) trackEvent("xmas_contest_score", { bells: f.bells, best: f.best });
    load();
  };
  const practise = async () => {
    if (!b) return;
    setHidden(true);
    trackEvent("xmas_contest_practice", { carol: b.carol });
    const r = await play(b.carol, false);
    setHidden(false);
    if (r?.completed) setResult({ practice: true, bells: r.bells });
  };
  const pick = async (href: string) => {
    if (!b?.me?.won) return;
    const d = await post({ pick: { day: b.me.won.day, href, ...(b.me.mail ? { contact } : {}) } });
    if (d) { setResult(null); trackEvent("xmas_contest_prize", {}); load(); }
  };
  // "Beat my score": a WhatsApp message to a friend with a link that opens the contest.
  const share = (bells: number) => {
    trackEvent("xmas_contest_share", { bells });
    const msg = `${t("I rang {n} golden bells in the SuperYou Christmas show 🔔 Can you beat me? There's a prize every day:").replace("{n}", String(bells))} https://www.superyoulb.com/?contest=1`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  };

  if (hidden) return null;
  const title = b ? t(titles[b.carol] ?? b.carol) : "";
  const wa = sent ? `https://wa.me/${sent.waNumber}?text=${encodeURIComponent(`BL-${sent.rid} ${t("Please send my bell contest code")}`)}` : "#";

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={t("Daily bell contest")}>
      {/* The background doesn't close the contest (a stray tap would end it by mistake): only × or Close do. */}
      <div className="absolute inset-0 bg-black/55" aria-hidden />
      <div className="xd-modal relative max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-3xl text-[#fbf2df] shadow-2xl" style={BG}>
        <button onClick={onClose} aria-label={t("Close")} className="absolute end-3 top-3 grid h-9 w-9 place-items-center rounded-full text-xl text-white/70 hover:bg-white/10">×</button>
        <div className="p-6">
          <p className="text-center text-4xl" aria-hidden dangerouslySetInnerHTML={{ __html: art("bell") }} />
          <h2 className="mt-1 text-center font-heading text-2xl font-semibold">{t("Daily bell contest")}</h2>
          {!b ? <p className="mt-4 text-center text-sm text-white/70">{err || "…"}</p> : !b.on ? (
            <p className="mt-3 text-center text-sm text-white/75">{t("The bell contest runs every day until 24 December. You can still play any carol for fun from Start the show.")}</p>
          ) : (
            <>
              <p className="mt-1 text-center text-sm text-white/75">
                {t("Today's carol")}: <b className="text-[#f7dc95]">{title}</b> · {t("about")} {b.seconds} {t("seconds")}
              </p>

              {/* The winner of an earlier day picks the prize */}
              {b.me?.won && (
                <div className="mt-4 rounded-2xl border border-[#e8c06a] bg-[#e8c06a]/15 p-3 text-center">
                  <p className="font-heading text-lg font-semibold text-[#f7dc95]">🏆 {t("You won on")} {b.me.won.day.slice(8)}/{b.me.won.day.slice(5, 7)}!</p>
                  {x.ornaments.length ? (
                    <>
                      <p className="mt-1 text-xs text-white/80">{t("Pick your prize: one ornament from our tree.")}</p>
                      {b.me.mail && <input value={contact} inputMode="tel" onChange={(e) => setContact(e.target.value)} placeholder={t("Your phone number, for delivery")} className={`${input} mt-2`} />}
                      <div className="mt-2 grid grid-cols-4 gap-2">
                        {x.ornaments.map((o) => (
                          <button key={o.href} disabled={wait} onClick={() => pick(o.href)} title={o.alt} className="aspect-square overflow-hidden rounded-full border-2 border-[#e8c06a] bg-white">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={o.src} alt={o.alt} className="h-full w-full object-cover" />
                          </button>
                        ))}
                      </div>
                    </>
                  ) : <p className="mt-1 text-xs text-white/80">{b.me.mail ? t("We'll email you to choose your prize.") : t("We'll message you on WhatsApp to choose your prize.")}</p>}
                </div>
              )}

              {/* How to play: always on screen before a try */}
              <div className="mt-4 rounded-2xl bg-white/5 p-3 text-sm">
                <p className="text-xs uppercase tracking-[0.2em] text-[#e8c06a]">{t("How to play")}</p>
                <ol className="mt-2 list-decimal space-y-1 ps-5 text-white/85">
                  <li>{t("Press Play: today's carol starts and the shop dances.")}</li>
                  <li>{t("Golden bells fly out of the tree. Tap each one before it falls.")}</li>
                  <li>{t("Every bell you ring is 1 point. You get 3 tries a day; your best counts.")}</li>
                  <li>{t("Play to the end: a stopped try doesn't count.")}</li>
                </ol>
                <p className="mt-2 text-xs text-white/65">{t("At midnight (Beirut time) the top score wins and picks one ornament from our tree. One win per person. Ties go to whoever scored first.")} {t("Run by SuperYou only: Apple, Google, Meta and WhatsApp are not sponsors or involved.")} <Link href="/christmas/terms/#contest" className="underline">{t("Terms")}</Link></p>
              </div>

              {/* Result of the last try */}
              {result && (
                <div className="mt-3 rounded-2xl border border-[#e8c06a]/50 p-3 text-center">
                  {"error" in result ? <p className="text-sm text-[#ffb4b4]">{result.error}</p> : (
                    <>
                      <p className="font-heading text-xl font-semibold">{t("You rang")} {result.bells} {t("bells")}!</p>
                      {"practice" in result
                        ? <p className="text-xs text-white/75">{t("Practice round: join to play for the prize.")}</p>
                        : <p className="text-xs text-white/75">{t("Best today")}: {result.best}{result.rank ? ` · #${result.rank}` : ""} · {result.left} {t("tries left")}</p>}
                      {result.bells > 0 && <button onClick={() => share(result.bells)} className="mt-2 rounded-full bg-[#25d366] px-4 py-1.5 text-xs font-bold text-white">{t("Challenge a friend on WhatsApp")}</button>}
                    </>
                  )}
                </div>
              )}

              {/* Today's top 10 */}
              <div className="mt-4">
                <p className="text-xs uppercase tracking-[0.2em] text-[#e8c06a]">{t("Today's top 10")}</p>
                {b.top.length ? (
                  <ol className="mt-2 space-y-1 text-sm">
                    {b.top.map((r, i) => (
                      <li key={i} className={`flex items-center justify-between rounded-lg px-3 py-1.5 ${r.me ? "bg-[#e8c06a]/25 font-bold" : "bg-white/5"}`}>
                        <span>{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`} {r.name}</span>
                        <span className="flex items-center gap-1 text-[#f7dc95]">{r.bells}<span className="text-xs" dangerouslySetInnerHTML={{ __html: art("bell") }} /></span>
                      </li>
                    ))}
                  </ol>
                ) : <p className="mt-2 text-sm text-white/60">{t("No scores yet today. Be the first!")}</p>}
                {b.yesterday && <p className="mt-2 text-xs text-white/60">{t("Yesterday's winner")}: {b.yesterday.name} ({b.yesterday.bells})</p>}
              </div>

              {err && <p className="mt-3 text-center text-sm text-[#ffb4b4]">{err}</p>}

              {step === "home" && (
                b.me ? (
                  <div className="mt-4">
                    <p className="text-center text-xs text-white/70">{t("Playing as")} <b className="text-white">{b.me.name}</b> · {b.me.left} {t("of")} {b.tries} {t("tries left today")}{b.me.best !== null ? ` · ${t("best")} ${b.me.best}` : ""}</p>
                    <button disabled={wait || b.me.left < 1} onClick={playForPrize} className="mt-2 w-full rounded-full bg-[#e8c06a] py-3 font-bold text-[#1b2a22] disabled:opacity-50">
                      {b.me.left < 1 ? t("Come back tomorrow for 3 new tries") : `▶ ${t("Play for today's prize")}`}
                    </button>
                    <button onClick={practise} className="mt-2 w-full rounded-full border border-white/25 py-2.5 text-sm font-semibold">{t("Practise (doesn't count)")}</button>
                    {watch && <button onClick={watch} className="mt-2 w-full rounded-full py-2 text-sm font-semibold text-[#f7dc95] underline-offset-4 hover:underline">✨ {t("Or just watch the full show")}</button>}
                  </div>
                ) : (
                  <div className="mt-4">
                    <button onClick={() => setStep("join")} className="w-full rounded-full bg-[#e8c06a] py-3 font-bold text-[#1b2a22]">🏆 {t("Join the contest")}</button>
                    <button onClick={practise} className="mt-2 w-full rounded-full border border-white/25 py-2.5 text-sm font-semibold">▶ {t("Just play for fun")}</button>
                    <p className="mt-2 text-center text-xs text-white/55">{t("No sign-up needed to play for fun. Join to play for the prize.")}</p>
                    {watch && <button onClick={watch} className="mt-2 w-full rounded-full py-2 text-sm font-semibold text-[#f7dc95] underline-offset-4 hover:underline">✨ {t("Or just watch the full show")}</button>}
                  </div>
                )
              )}

              {step === "join" && (
                <div className="mt-4 space-y-3">
                  <label className="block text-xs uppercase tracking-[0.2em] text-[#e8c06a]">{t("Name on the scoreboard")}
                    <input value={form.name} maxLength={16} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t("e.g. Maya B")} className={input} />
                  </label>
                  {via === "email" ? (
                    <label className="block text-xs uppercase tracking-[0.2em] text-[#e8c06a]">{t("Your email")}
                      <input value={form.email} type="email" inputMode="email" autoComplete="email" onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@example.com" className={input} />
                    </label>
                  ) : (
                    <label className="block text-xs uppercase tracking-[0.2em] text-[#e8c06a]">{t("Your WhatsApp number")}
                      <input value={form.phone} inputMode="tel" onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="03 123 456" className={input} />
                    </label>
                  )}
                  <button type="button" onClick={() => setVia(via === "email" ? "whatsapp" : "email")} className="text-xs text-white/70 underline">{via === "email" ? t("Use WhatsApp instead") : t("Use email instead")}</button>
                  <label className="flex cursor-pointer items-start gap-2 text-xs text-white/75">
                    <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} className="mt-0.5 accent-[#e8c06a]" />
                    <span>{via === "email" ? t("I accept the contest terms. My email is used to check it's me and to contact me if I win; it's never shown.") : t("I accept the contest terms. My number is used to check it's me and to contact me if I win; it's never shown.")} <Link href="/christmas/terms/#contest" className="underline">{t("Terms")}</Link></span>
                  </label>
                  {via === "whatsapp" && <label className="flex cursor-pointer items-start gap-2 text-xs text-white/75">
                    <input type="checkbox" checked={form.remind} onChange={(e) => setForm({ ...form, remind: e.target.checked })} className="mt-0.5 accent-[#e8c06a]" />
                    <span>{t("Optional: remind me on WhatsApp each morning when my tries are back (until 24 December; reply STOP anytime).")}</span>
                  </label>}
                  <button disabled={wait} onClick={join} className="w-full rounded-full bg-[#e8c06a] py-3 font-bold text-[#1b2a22] disabled:opacity-50">{via === "email" ? t("Email me my code") : t("Send my code on WhatsApp")}</button>
                  <button onClick={() => { setStep("home"); setErr(""); }} className="w-full py-1 text-sm text-white/65">{t("Back")}</button>
                </div>
              )}

              {step === "code" && sent && (
                <div className="mt-4 space-y-3">
                  {sent.via === "email"
                    ? <p className="text-sm text-white/80">{t("We emailed a 6-digit code to")} {sent.phoneEnd}. {t("Check your spam folder if you don't see it.")}</p>
                    : sent.sent
                    ? <p className="text-sm text-white/80">{t("We sent a 6-digit code to the WhatsApp ending")} …{sent.phoneEnd}.</p>
                    : <>
                        <p className="text-sm text-white/80">{t("Tap below to message us from the WhatsApp ending")} …{sent.phoneEnd}{t(": we reply straight away with your 6-digit code.")}</p>
                        <a href={wa} target="_blank" rel="noreferrer" onClick={() => trackEvent("xmas_contest_code_wa", {})} className="block rounded-full bg-[#25d366] py-3 text-center font-bold text-white">{t("Get my code on WhatsApp")}</a>
                      </>}
                  <input value={code} inputMode="numeric" maxLength={6} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" className={`${input} text-center text-2xl tracking-[0.4em]`} />
                  <button disabled={wait || code.length < 6} onClick={verify} className="w-full rounded-full bg-[#e8c06a] py-3 font-bold text-[#1b2a22] disabled:opacity-50">{t("Confirm")}</button>
                  {sent.sent && sent.via !== "email" && <a href={wa} target="_blank" rel="noreferrer" className="block rounded-full border border-[#25d366] py-2.5 text-center text-sm font-semibold text-[#9ff0be]">{t("Didn't get it? Message us on WhatsApp and we'll reply with it")}</a>}
                  <button onClick={() => { setStep("join"); setErr(""); }} className="w-full py-1 text-sm text-white/65">{t("Change number")}</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Home page: today's top 3 in the bell contest, with a way in. Hidden when the contest is off or nobody has played. */
export function ContestStrip() {
  const t = useT();
  const [b, setB] = useState<Board | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/xmas/contest", { cache: "no-store" }).then((r) => r.json()).then((d: Board) => { if (live) setB(d); }).catch(() => null);
    return () => { live = false; };
  }, []);
  if (!b?.on) return null;
  return (
    <Link href="/?contest=1" scroll={false} onClick={() => trackEvent("xmas_contest_strip", {})} className="mx-auto mt-4 flex max-w-md items-center gap-3 rounded-2xl border border-[#e8c06a]/50 bg-black/20 px-4 py-2.5 text-start text-sm hover:bg-black/30 md:mx-0">
      <span aria-hidden className="text-2xl">🏆</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#e8c06a]">{t("Today's bell contest")}</span>
        <span className="block truncate text-white/90">
          {b.top.length ? b.top.slice(0, 3).map((r, i) => `${["🥇", "🥈", "🥉"][i]} ${r.name} ${r.bells}`).join("  ") : t("No scores yet today. Be the first!")}
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-[#e8c06a] px-3 py-1.5 text-xs font-bold text-[#1b2a22]">{t("Play")}</span>
    </Link>
  );
}
