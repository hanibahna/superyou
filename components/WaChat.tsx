"use client";

// Website WhatsApp chat (Admin → WhatsApp → Website chat).
//  popup: the green button opens a small card with quick choices; each opens WhatsApp with the message typed.
//  live:  the shopper chats here; our team answers from WhatsApp and the replies show up in this window.

import { floatMode } from "@/lib/floating";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/site-context";
import { chatPhoneOk, type ChatMedia, type ChatMsg, type PublicChat } from "@/lib/wa-chat-config";

// Sounds like the WhatsApp app: a soft "pop" when your message goes, a two-note chime when the team replies.
// Drawn with Web Audio (no sound files). Browsers allow sound only after a tap, so the first tap unlocks it.
let audio: AudioContext | null = null;
const soundOn = () => { try { return localStorage.getItem("sy:chat-sound") !== "off"; } catch { return true; } };
function unlockSound() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audio && AC) audio = new AC();
    void audio?.resume();
  } catch { /* no audio */ }
}
function SoundToggle() {
  const t = useT();
  const [on, setOn] = useState(true);
  useEffect(() => setOn(soundOn()), []);
  return <button type="button" onClick={() => { const v = !on; setOn(v); try { localStorage.setItem("sy:chat-sound", v ? "on" : "off"); } catch { /* private mode */ } if (v) { unlockSound(); playSound("in"); } }} className="underline" aria-pressed={on}>{on ? `🔔 ${t("Sound on")}` : `🔕 ${t("Sound off")}`}</button>;
}

function playSound(kind: "in" | "out") {
  if (!audio || !soundOn()) return;
  const notes = kind === "in" ? [[1046, 0], [1568, 0.12]] : [[740, 0], [988, 0.05]];
  const t0 = audio.currentTime + 0.01;
  for (const [f, at] of notes) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(f, t0 + at);
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(kind === "in" ? 0.22 : 0.12, t0 + at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + (kind === "in" ? 0.32 : 0.12));
    o.connect(g).connect(audio.destination);
    o.start(t0 + at); o.stop(t0 + at + 0.35);
  }
  if (kind === "in") try { navigator.vibrate?.(120); } catch { /* no vibration */ }
}

const KEY = "sy-wachat";
const EMOJIS = ["😊","😂","🥰","😍","😉","🙂","😅","🤔","😮","😢","😭","🙈","🤗","😎","🤩","😴","🙏","👍","👌","👏","🙌","💪","👋","🤝","❤️","💚","💛","💜","✨","🔥","🎉","🎁","🌸","🌿","💧","☀️","🧴","💄","💅","🧼","🛍️","📦","🚚","💳","✅","❌","❓","⭐"];
type Saved = { sid: string; name: string; phone: string; seen: number; consent?: boolean };

const WaIcon = ({ size = 26 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" aria-hidden>
    <path d="M16 3a13 13 0 00-11.1 19.7L3 29l6.5-1.8A13 13 0 1016 3zm0 23.6c-2 0-4-.6-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.6 10.6 0 1116 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.7 8.7 0 01-4.3-3.8c-.3-.6.3-.5.9-1.7.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 00-.9.4 3.6 3.6 0 00-1.1 2.7 6.3 6.3 0 001.3 3.3 14.4 14.4 0 005.5 4.9c2 .9 2.8.9 3.8.8a3.2 3.2 0 002.1-1.5 2.6 2.6 0 00.2-1.5c-.1-.2-.3-.3-.6-.5z" />
  </svg>
);

const newSid = () => (crypto.randomUUID?.() ?? `${Math.random()}${Date.now()}`).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 32).padEnd(24, "0");
const load = (): Saved | null => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };
const store = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
const waLink = (n: string, text?: string) => `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

export function WaChat({ cfg, stacked }: { cfg: PublicChat; stacked: boolean /* the AI advisor button sits below on phones */ }) {
  const t = useT();
  const path = usePathname() ?? "";
  // Product, bag and checkout pages have a sticky buy bar on phones: keep the button off it there.
  const mode = floatMode(path);
  const busyPage = mode !== "all";
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener("open-wa-chat", h);
    return () => window.removeEventListener("open-wa-chat", h);
  }, []);

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label={t("Chat with us on WhatsApp")}
          className={`fixed ${stacked ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(5.75rem+env(safe-area-inset-bottom))]"} end-3 z-40 h-12 w-12 place-items-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 wa-launch md:bottom-5 md:end-5 md:h-14 md:w-14 ${mode === "none" ? "hidden" : busyPage || stacked ? "hidden md:grid" : "grid"}`}
        >
          <WaIcon />
          {unread > 0 && <span className="absolute -end-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold">{unread}</span>}
        </button>
      )}
      {cfg.mode === "live" ? (
        <LiveChat cfg={cfg} open={open} onClose={() => setOpen(false)} setUnread={setUnread} />
      ) : (
        open && <Panel cfg={cfg} onClose={() => setOpen(false)}><PopupBody cfg={cfg} /></Panel>
      )}
    </>
  );
}

/** On phones the chat fills the part of the screen the keyboard leaves free (like the WhatsApp app). */
function usePhoneViewport() {
  const [vp, setVp] = useState<{ h: number; top: number; kb: boolean } | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const v = window.visualViewport;
    const f = () => {
      if (!mq.matches) return setVp(null);
      const h = v?.height ?? window.innerHeight;
      setVp({ h, top: v?.offsetTop ?? 0, kb: window.innerHeight - h > 120 });
    };
    f();
    v?.addEventListener("resize", f); v?.addEventListener("scroll", f); mq.addEventListener("change", f);
    return () => { v?.removeEventListener("resize", f); v?.removeEventListener("scroll", f); mq.removeEventListener("change", f); };
  }, []);
  // The page behind must not scroll while the chat is full-screen.
  useEffect(() => {
    if (!vp) return;
    const html = document.documentElement, was = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { html.style.overflow = was; };
  }, [!!vp]); // eslint-disable-line react-hooks/exhaustive-deps
  return vp;
}

function Panel({ cfg, onClose, children, footer }: { cfg: PublicChat; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  const t = useT();
  const vp = usePhoneViewport();
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  // Keyboard opens or closes: keep the latest message in view.
  useEffect(() => { const b = body.current; if (b) b.scrollTop = b.scrollHeight; }, [vp?.h]);
  return (
    <div
      role="dialog"
      aria-label={cfg.title}
      data-kb={vp?.kb ? "true" : "false"}
      style={vp ? { top: vp.top, height: vp.h } : undefined}
      className={vp
        ? "wa-panel group/chat fixed inset-x-0 z-[60] flex flex-col overflow-hidden bg-white"
        : "wa-panel group/chat fixed inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-[60] flex max-h-[min(560px,calc(100dvh-5rem))] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-black/5 md:inset-x-auto md:bottom-5 md:end-5 md:w-[370px]"}
    >
      <div className={`wa-head relative flex items-center gap-3 bg-[#075E54] px-4 py-3 text-white ${vp && !vp.kb ? "pt-[calc(0.75rem+env(safe-area-inset-top))]" : ""}`}>
        <span className="wa-avatar relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#25D366]"><WaIcon size={22} /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{cfg.title}</p>
          {cfg.hours && <p className="truncate text-xs text-white/80">{cfg.hours}</p>}
        </div>
        <button onClick={onClose} aria-label={t("Close")} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div ref={body} className="wa-body min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#ECE5DD] px-3 py-4"><p className="wa-xmas-note mx-auto mb-3 hidden w-fit max-w-[90%] rounded-lg px-3 py-1.5 text-center text-[12.5px]">🎄 {t("Season's greetings! Ask us about Christmas gifts for anyone on your list.")}</p>{children}</div>
      {footer}
    </div>
  );
}

/** WhatsApp-style ticks: ✓ sent, ✓✓ delivered to the team's phone, blue ✓✓ read, clock = waiting for the team. */
const Ticks = ({ st }: { st?: string }) => {
  if (!st) return null;
  if (st === "queued") return <span className="ms-1 inline-block align-bottom text-xs text-black/40" title="Waiting for our team" aria-label="Waiting for our team">🕓</span>;
  const two = st === "delivered" || st === "read";
  return (
    <span className={`ms-1 inline-block align-bottom text-[12px] font-bold leading-none ${st === "read" ? "text-[#34B7F1]" : "text-black/40"}`} title={st === "read" ? "Read" : two ? "Delivered" : "Sent"} aria-label={st === "read" ? "Read" : two ? "Delivered" : "Sent"}>
      {two ? "✓✓" : "✓"}
    </span>
  );
};

const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f|\u20e3|[#*0-9]|\s)+$/u;
function bigEmoji(x: React.ReactNode) {
  if (typeof x !== "string" || !EMOJI_ONLY.test(x) || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x)) return false;
  const s = x.replace(/\s/g, "");
  const n = typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter().segment(s)].length : Array.from(s).length;
  return n <= 3;
}

/** A photo, sticker, voice note, video or file from the team (served through our site, never a WhatsApp link). */
export function MediaView({ media, src }: { media: ChatMedia; src: string }) {
  if (media.kind === "sticker") return <img src={src} alt="Sticker" loading="lazy" className="block h-32 w-32 object-contain" />;
  if (media.kind === "image") return <a href={src} target="_blank" rel="noreferrer"><img src={src} alt="Photo" loading="lazy" className="mb-1 block max-h-64 w-full rounded-xl object-cover" /></a>;
  if (media.kind === "audio") return <audio src={src} controls preload="metadata" className="mb-1 block h-10 w-60 max-w-full" />;
  if (media.kind === "video") return <video src={src} controls preload="metadata" playsInline className="mb-1 block max-h-64 w-full rounded-xl" />;
  return <a href={src} className="mb-1 flex items-center gap-2 rounded-xl bg-black/5 px-3 py-2 text-[13px] font-semibold underline">📄 {media.name || "File"}</a>;
}

const Bubble = ({ mine, children, at, st, by, media, src }: { mine?: boolean; children: React.ReactNode; at?: string; st?: string; by?: string; media?: ChatMedia; src?: string }) => (
  <div className={`mb-2 flex ${mine ? "justify-end" : "justify-start"}`}>
    <div className={media?.kind === "sticker" && !children
      ? "max-w-[85%] px-1"
      : media
      ? `max-w-[85%] break-words rounded-2xl p-1.5 text-[14px] leading-snug shadow-sm ${mine ? "rounded-ee-sm bg-[#DCF8C6]" : "rounded-es-sm bg-white"}`
      : bigEmoji(children)
      ? "max-w-[85%] px-1 text-[40px] leading-tight"
      : `max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[14px] leading-snug shadow-sm ${mine ? "rounded-ee-sm bg-[#DCF8C6]" : "rounded-es-sm bg-white"}`}>
      {by && !mine && media?.kind !== "sticker" && <span className={`block text-[12px] font-bold leading-tight text-[#075E54] ${media ? "px-1.5 pb-1" : ""}`}>{by} · SuperYou</span>}
      {media && src && <MediaView media={media} src={src} />}
      {media && children ? <span className="block whitespace-pre-wrap px-1.5">{children}</span> : children}
      {at && <span className="ms-2 inline-block align-bottom text-xs leading-snug text-black/40">{new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
      {mine && <Ticks st={st} />}
    </div>
  </div>
);

function PopupBody({ cfg }: { cfg: PublicChat }) {
  const t = useT();
  return (
    <>
      <Bubble>{cfg.greeting}</Bubble>
      <div className="mt-3 flex flex-col items-end gap-2">
        {cfg.choices.map((c) => (
          <a key={c.label} href={waLink(cfg.number, c.text)} target="_blank" rel="noreferrer" className="rounded-full border border-[#25D366] bg-white px-4 py-2 text-sm font-semibold text-[#075E54] shadow-sm transition hover:bg-[#25D366] hover:text-white">
            {c.label}
          </a>
        ))}
        <a href={waLink(cfg.number)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#1ebe5b]">
          <WaIcon size={18} />{t("Open WhatsApp")}
        </a>
      </div>
    </>
  );
}

function LiveChat({ cfg, open, onClose, setUnread }: { cfg: PublicChat; open: boolean; onClose: () => void; setUnread: (n: number) => void }) {
  const t = useT();
  const [me, setMe] = useState<Saved | null>(null);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [ticks, setTicks] = useState<Record<number, string>>({});
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [emojis, setEmojis] = useState(false);
  const count = useRef(0);
  // Put the emoji where the cursor is (the phone keyboard stays open: the button never takes the focus).
  const addEmoji = (e: string) => {
    const el = box.current;
    const a = el?.selectionStart ?? text.length, b = el?.selectionEnd ?? text.length;
    const next = (text.slice(0, a) + e + text.slice(b)).slice(0, 1500);
    setText(next);
    requestAnimationFrame(() => { if (el) { el.setSelectionRange(a + e.length, a + e.length); } });
  };

  useEffect(() => {
    const s = load();
    if (s) { setMe(s); setName(s.name); setPhone(s.phone); setConsent(!!s.consent); }
  }, []);

  // Browsers allow sound only after a tap: unlock on the first tap anywhere on the page.
  useEffect(() => {
    const once = () => { unlockSound(); window.removeEventListener("pointerdown", once); };
    window.addEventListener("pointerdown", once);
    return () => window.removeEventListener("pointerdown", once);
  }, []);

  const poll = useCallback(async () => {
    if (!me?.sid) return;
    const r = await fetch(`/api/chat/?sid=${me.sid}&after=${count.current}`, { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    if (d?.ticks) setTicks(d.ticks);
    if (!d?.messages?.length) return;
    // A reply from the team after the chat was loaded: chime (and show it in the tab title if the page is in the background).
    if (count.current > 0 && (d.messages as ChatMsg[]).some((m) => m.from === "team")) {
      playSound("in");
      if (document.hidden) { const was = document.title; document.title = "💬 New reply · SuperYou"; const back = () => { document.title = was; document.removeEventListener("visibilitychange", back); }; document.addEventListener("visibilitychange", back); }
    }
    count.current += d.messages.length;
    setMsgs((m) => [...m, ...d.messages]);
  }, [me?.sid]);

  // Fast while open, slow in the background (only once a chat exists).
  useEffect(() => {
    if (!me?.sid) return;
    poll();
    const id = setInterval(() => { if (document.visibilityState === "visible") poll(); }, open ? 4000 : 25000);
    return () => clearInterval(id);
  }, [me?.sid, open, poll]);

  // Closing the chat box, leaving the page or the browser: the team is told at once (server: once per unanswered message).
  const bye = useCallback(() => {
    if (!me?.sid) return;
    try { navigator.sendBeacon(`/api/chat/leave/?sid=${me.sid}`); } catch {}
  }, [me?.sid]);
  useEffect(() => {
    if (!me?.sid) return;
    const vis = () => {
      if (document.visibilityState === "hidden") bye();
      else fetch(`/api/chat/?sid=${me.sid}&after=100000`, { cache: "no-store" }).catch(() => null); // back: mark present at once
    };
    window.addEventListener("pagehide", bye);
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("pagehide", bye); document.removeEventListener("visibilitychange", vis); };
  }, [me?.sid, bye]);

  useEffect(() => {
    if (!me) return;
    const teamCount = msgs.filter((m) => m.from === "team").length;
    if (open) {
      if (me.seen !== teamCount) { const s = { ...me, seen: teamCount }; setMe(s); store(s); }
      setUnread(0);
    } else setUnread(Math.max(0, teamCount - me.seen));
  }, [msgs, open, me, setUnread]);

  useEffect(() => { if (open) end.current?.scrollIntoView({ block: "end" }); }, [msgs, open]);

  const send = async (raw: string) => {
    const body = raw.trim();
    if (!body || sending) return;
    unlockSound();
    if (!name.trim() || !chatPhoneOk(phone)) { setErr(t("Please add your name and WhatsApp number first.")); return; }
    setErr("");
    const s: Saved = me ?? { sid: newSid(), name: "", phone: "", seen: 0 };
    const next = { ...s, name: name.trim(), phone: phone.trim(), consent };
    setMe(next);
    store(next);
    setEditing(false);
    setSending(true);
    const r = await fetch("/api/chat/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sid: next.sid, name: next.name, phone: next.phone, consent, text: body, page: location.pathname }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setSending(false);
    if (!r?.ok) { setErr(d.error || t("Couldn't send. Please try again or open WhatsApp.")); return; }
    setText("");
    setEmojis(false);
    playSound("out");
    // The poll picks up the stored copy (and, later, the team's replies).
    setTimeout(poll, 300);
  };

  if (!open) return null;
  const started = msgs.length > 0;
  return (
    <Panel
      cfg={cfg}
      onClose={() => { bye(); onClose(); }}
      footer={
        <div className="border-t border-black/5 bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] group-data-[kb=true]/chat:pb-2 md:pb-3">
          {me?.name && me?.phone && !editing && (
            <p className="mb-2 text-xs text-muted group-data-[kb=true]/chat:hidden">
              {t("Chatting as")} <b>{me.name}</b> · {me.phone} · <button type="button" onClick={() => setEditing(true)} className="underline">{t("Change")}</button>
            </p>
          )}
          {(!(me?.name && me?.phone) || editing) && (
            <div className="mb-2">
              <div className="grid grid-cols-2 gap-2">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Your name")} aria-label={t("Your name")} required autoComplete="name" maxLength={60} className="min-w-0 rounded-full border border-line px-3 py-2 text-[16px] md:text-sm" />
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t("WhatsApp number")} aria-label={t("WhatsApp number")} required type="tel" autoComplete="tel" inputMode="tel" maxLength={20} className="min-w-0 rounded-full border border-line px-3 py-2 text-[16px] md:text-sm" />
              </div>
              <p className="mt-1.5 text-xs text-muted">{t("If you leave the page, our team will continue with you on WhatsApp.")}</p>
              <label className="mt-1.5 flex items-start gap-2 text-xs leading-snug text-ink">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#25D366]" />
                <span>{t("Yes, SuperYou may contact me on WhatsApp for follow-ups, order status, offers and promotions. I can reply STOP at any time.")}</span>
              </label>
            </div>
          )}
          {emojis && (
            <div className="mb-2 grid max-h-40 grid-cols-8 gap-0.5 overflow-y-auto rounded-2xl border border-line bg-white p-1.5" role="listbox" aria-label={t("Emojis")}>
              {EMOJIS.map((e) => (
                <button key={e} type="button" onPointerDown={(ev) => ev.preventDefault()} onClick={() => addEmoji(e)} className="grid h-9 place-items-center rounded-lg text-[22px] hover:bg-black/5" aria-label={e}>{e}</button>
              ))}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex items-end gap-2">
            <button type="button" onPointerDown={(ev) => ev.preventDefault()} onClick={() => setEmojis((v) => !v)} aria-label={t("Emojis")} aria-expanded={emojis} className={`grid h-[42px] w-[34px] shrink-0 place-items-center rounded-full text-[22px] ${emojis ? "opacity-100" : "opacity-60 hover:opacity-100"}`}>😊</button>
            <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} rows={1} maxLength={1500} placeholder={t("Type a message")} enterKeyHint="send" className="max-h-28 min-h-[42px] min-w-0 flex-1 resize-none rounded-2xl border border-line px-3 py-2 text-[16px] md:py-2.5 md:text-sm" />
            <button disabled={sending || !text.trim()} aria-label={t("Send")} className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-[#25D366] text-white disabled:opacity-50">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M3 20l18-8L3 4v6l12 2-12 2z" /></svg>
            </button>
          </form>
          {err && <p className="mt-1.5 text-xs text-red-700">{err}</p>}
          <p className="mt-2 text-center text-xs text-muted group-data-[kb=true]/chat:hidden">
            {t("Your messages go to our team on WhatsApp.")} <Link href="/pages/privacy-policy/" className="underline">{t("Privacy")}</Link> · <a href={waLink(cfg.number)} target="_blank" rel="noreferrer" className="underline">{t("Open WhatsApp instead")}</a> · <SoundToggle />
          </p>
        </div>
      }
    >
      <Bubble>{cfg.greeting}</Bubble>
      {!started && cfg.choices.length > 0 && (
        <div className="mb-3 flex flex-wrap justify-end gap-2">
          {cfg.choices.filter((c) => c.text.toUpperCase() !== "START").map((c) => (
            <button key={c.label} onClick={() => (name.trim() && chatPhoneOk(phone) ? send(c.text) : (setText(c.text), setErr(t("Please add your name and WhatsApp number first."))))} className="rounded-full border border-[#25D366] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#075E54] shadow-sm hover:bg-[#25D366] hover:text-white">
              {c.label}
            </button>
          ))}
        </div>
      )}
      {msgs.map((m, i) => <Bubble key={i} mine={m.from === "you"} at={m.at} st={ticks[i]} by={m.by} media={m.media} src={m.media && me?.sid ? `/api/chat/media/?sid=${me.sid}&i=${i}` : undefined}>{m.text || null}</Bubble>)}
      {started && msgs[msgs.length - 1].from === "you" && <p className="mt-1 text-center text-xs text-black/50">{t("Sent to our team. We'll reply here, or on WhatsApp if you leave the page.")}</p>}
      <div ref={end} />
    </Panel>
  );
}
