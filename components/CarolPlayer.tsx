"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/site-context";
import { PLAYLIST, musicMuted, musicState, playTrack, setMusicBackground, setMusicMuted, setSound, startMusic, stopMusic, type MusicState } from "@/lib/xmas-sound";

/** Open the Christmas playlist panel from anywhere (the ♪ button, the dance pop-up, the music hint). */
export const openCarolPlayer = () => window.dispatchEvent(new CustomEvent("xmas-player", { detail: true }));
const HIDE = "xmas-player-hide";
/** Opens the playlist by itself once per visit, unless the shopper ticked "Don't show this again". */
export function autoOpenCarolPlayer(force = false) {
  try {
    if (!force && (localStorage.getItem(HIDE) === "never" || sessionStorage.getItem(HIDE))) return;
    sessionStorage.setItem(HIDE, "1");
  } catch { if (!force) return; }
  openCarolPlayer();
}

/** One sound switch for the whole site: mutes or unmutes the carols, the show and the little sound effects together. */
export function MuteButton({ className = "", label = false }: { className?: string; label?: boolean }) {
  const t = useT();
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    setMuted(musicMuted());
    const f = (e: Event) => setMuted((e as CustomEvent<MusicState>).detail.muted);
    window.addEventListener("xmas-music-state", f);
    return () => window.removeEventListener("xmas-music-state", f);
  }, []);
  const txt = muted ? t("Sound is off: tap to turn it on") : t("Mute all Christmas sound");
  return (
    <button data-xmas-music onClick={() => { setMusicMuted(!muted); setSound(muted); }} aria-pressed={muted} aria-label={txt} title={txt} className={className}>
      <span aria-hidden>{muted ? "🔇" : "🔊"}</span>{label && <span className="ms-1.5">{muted ? t("Sound off") : t("Mute")}</span>}
    </button>
  );
}

// Christmas playlist: full-length instrumental carols, one after another. Play / pause, previous / next,
// pick a carol, and choose to keep it playing in the background (other tabs, phone locked).
export function CarolPlayer() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<MusicState>({ on: false, track: 0, background: false, muted: false });
  const [never, setNever] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { try { setNever(localStorage.getItem(HIDE) === "never"); } catch { /* private mode */ } }, []);
  const dontShow = (on: boolean) => { setNever(on); try { if (on) localStorage.setItem(HIDE, "never"); else localStorage.removeItem(HIDE); } catch { /* private mode */ } };
  useEffect(() => {
    setS(musicState());
    const f = (e: Event) => setS((e as CustomEvent<MusicState>).detail);
    const o = (e: Event) => setOpen(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener("xmas-music-state", f);
    window.addEventListener("xmas-player", o);
    return () => { window.removeEventListener("xmas-music-state", f); window.removeEventListener("xmas-player", o); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  if (!open) return null;
  const cur = PLAYLIST[s.track];
  const link = `${location.origin}/christmas/?playlist=1`;
  const shareText = `🎄 ${t("A Christmas playlist for your Christmas Eve dinner")}: ${PLAYLIST.length} ${t("instrumental carols, free to play, one after another")} 🎶 ${link}`;
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: t("Christmas playlist"), text: shareText, url: link }); return; } catch { /* closed */ } }
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* no clipboard */ }
  };
  return (
    <div role="dialog" aria-label={t("Christmas playlist")} className="fixed inset-x-3 bottom-24 z-[66] mx-auto max-h-[calc(100dvh-7rem)] max-w-sm overflow-y-auto rounded-3xl text-[#fbf2df] shadow-2xl md:inset-x-auto md:bottom-6 md:start-6 md:w-[22rem]" style={{ background: "radial-gradient(120% 90% at 50% 0%,#2c5d47 0%,#173d2f 55%,#0c2219 100%)" }}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <p className="text-[10px] uppercase tracking-[0.3em] text-[#e8c06a]">{t("Christmas playlist")} · {t("instrumental")}</p>
          <p className="mt-1 font-serif text-xl font-semibold leading-tight">{t(cur.title)}</p>
          <p className="mt-0.5 text-xs text-white/60">{s.track + 1} / {PLAYLIST.length}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {/* minimise: the panel hides and the music carries on; close: the panel hides and the music stops */}
          <button onClick={() => setOpen(false)} aria-label={t("Minimise: the music keeps playing")} title={t("Minimise: the music keeps playing")} className="grid h-8 w-8 place-items-center rounded-full text-lg text-white/70 hover:bg-white/10">–</button>
          <button onClick={() => { stopMusic(true); setOpen(false); }} aria-label={t("Close and stop the music")} title={t("Close and stop the music")} className="grid h-8 w-8 place-items-center rounded-full text-lg text-white/70 hover:bg-white/10">×</button>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-center gap-2 px-5">
        <button onClick={() => playTrack(s.track - 1)} aria-label={t("Previous carol")} className="grid h-10 w-10 place-items-center rounded-full text-lg hover:bg-white/10">⏮</button>
        <button onClick={() => (s.on ? stopMusic(true) : startMusic(true))} aria-label={s.on ? t("Pause") : t("Play")} className="grid h-14 w-14 place-items-center rounded-full border border-[#e8c06a] bg-[#a32d2d] text-2xl text-white shadow-lg hover:bg-[#8a2323]">
          <span className={s.on ? "" : "ps-1"}>{s.on ? "❚❚" : "▶"}</span>
        </button>
        <button onClick={() => playTrack(s.track + 1)} aria-label={t("Next carol")} className="grid h-10 w-10 place-items-center rounded-full text-lg hover:bg-white/10">⏭</button>
      </div>
      <div className="mt-3 flex items-center justify-center gap-2 px-5">
        <button onClick={() => setMusicMuted(!s.muted)} aria-pressed={s.muted} className={`rounded-full border px-4 py-1.5 text-xs font-semibold ${s.muted ? "border-[#e8c06a] bg-[#e8c06a]/20 text-[#f7dc95]" : "border-white/25 text-white/85 hover:bg-white/10"}`}>{s.muted ? `🔇 ${t("Muted: tap for sound")}` : `🔊 ${t("Mute")}`}</button>
        {s.on && <button onClick={() => stopMusic(true)} className="rounded-full border border-white/25 px-4 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/10">■ {t("Stop the music")}</button>}
      </div>
      <p className="mt-2 px-5 text-center text-[11px] text-white/55">{s.on ? t("To stop: pause, Stop the music, or close with ×.") : t("The music is off. Press play to start it.")}</p>
      <ol className="mt-3 max-h-36 overflow-y-auto px-3 [scrollbar-width:thin]">
        {PLAYLIST.map((c, i) => (
          <li key={c.id}>
            <button onClick={() => playTrack(i)} className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start text-sm ${i === s.track ? "bg-white/10 text-[#f7dc95]" : "text-white/80 hover:bg-white/5"}`}>
              <span className="w-5 text-end text-xs text-white/45">{i === s.track && s.on ? <span className="xmas-note inline-block">♫</span> : i + 1}</span>
              {t(c.title)}
            </button>
          </li>
        ))}
      </ol>
      <p className="mx-5 mt-2 text-[11px] text-white/50">{t("Plays every carol in order, then starts again")}</p>
      <div className="mx-5 mt-3 border-t border-white/10 pt-3">
        <p className="text-xs font-semibold text-[#f7dc95]">🎄 {t("Send it to a friend for Christmas Eve dinner")}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer" className="rounded-full bg-[#25D366] py-2 text-center text-xs font-bold text-white">WhatsApp</a>
          <button onClick={share} className="rounded-full border border-white/30 py-2 text-xs font-semibold">{copied ? `✓ ${t("Link copied")}` : t("Share the link")}</button>
        </div>
      </div>
      <label className="mx-5 mt-3 flex cursor-pointer items-start gap-2 border-t border-white/10 pt-3 text-xs text-white/75">
        <input type="checkbox" checked={s.background} onChange={(e) => setMusicBackground(e.target.checked)} className="mt-0.5 accent-[#e8c06a]" />
        <span>{t("Keep playing in the background")}<span className="block text-white/50">{t("Carry on while you use other apps or tabs, or lock your phone.")}</span></span>
      </label>
      <label className="mx-5 mb-4 mt-2 flex cursor-pointer items-center gap-2 text-xs text-white/75">
        <input type="checkbox" checked={never} onChange={(e) => dontShow(e.target.checked)} className="accent-[#e8c06a]" />
        {t("Don't show this again")}
      </label>
    </div>
  );
}
