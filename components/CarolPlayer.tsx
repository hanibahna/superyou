"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/site-context";
import { PLAYLIST, musicState, playTrack, setMusicBackground, startMusic, stopMusic, type MusicState } from "@/lib/xmas-sound";

/** Open the Christmas playlist panel from anywhere (the ♪ button, the dance pop-up, the music hint). */
export const openCarolPlayer = () => window.dispatchEvent(new CustomEvent("xmas-player", { detail: true }));

// Christmas playlist: full-length instrumental carols, one after another. Play / pause, previous / next,
// pick a carol, and choose to keep it playing in the background (other tabs, phone locked).
export function CarolPlayer() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<MusicState>({ on: false, track: 0, background: false });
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
  return (
    <div role="dialog" aria-label={t("Christmas playlist")} className="fixed inset-x-3 bottom-24 z-[66] mx-auto max-w-sm overflow-hidden rounded-3xl text-[#fbf2df] shadow-2xl md:inset-x-auto md:bottom-6 md:start-6 md:w-[22rem]" style={{ background: "radial-gradient(120% 90% at 50% 0%,#2c5d47 0%,#173d2f 55%,#0c2219 100%)" }}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <p className="text-[10px] uppercase tracking-[0.3em] text-[#e8c06a]">{t("Christmas playlist")} · {t("instrumental")}</p>
          <p className="mt-1 font-serif text-xl font-semibold leading-tight">{t(cur.title)}</p>
          <p className="mt-0.5 text-xs text-white/60">{s.track + 1} / {PLAYLIST.length}</p>
        </div>
        <button onClick={() => setOpen(false)} aria-label={t("Close")} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg text-white/70 hover:bg-white/10">×</button>
      </div>
      <div className="mt-3 flex items-center justify-center gap-4 px-5">
        <button onClick={() => playTrack(s.track - 1)} aria-label={t("Previous carol")} className="grid h-10 w-10 place-items-center rounded-full text-lg hover:bg-white/10">⏮</button>
        <button onClick={() => (s.on ? stopMusic(true) : startMusic(true))} aria-label={s.on ? t("Pause") : t("Play")} className="grid h-14 w-14 place-items-center rounded-full border border-[#e8c06a] bg-[#a32d2d] text-2xl text-white shadow-lg hover:bg-[#8a2323]">
          <span className={s.on ? "" : "ps-1"}>{s.on ? "❚❚" : "▶"}</span>
        </button>
        <button onClick={() => playTrack(s.track + 1)} aria-label={t("Next carol")} className="grid h-10 w-10 place-items-center rounded-full text-lg hover:bg-white/10">⏭</button>
      </div>
      <ol className="mt-3 max-h-44 overflow-y-auto px-3 [scrollbar-width:thin]">
        {PLAYLIST.map((c, i) => (
          <li key={c.id}>
            <button onClick={() => playTrack(i)} className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start text-sm ${i === s.track ? "bg-white/10 text-[#f7dc95]" : "text-white/80 hover:bg-white/5"}`}>
              <span className="w-5 text-end text-xs text-white/45">{i === s.track && s.on ? <span className="xmas-note inline-block">♫</span> : i + 1}</span>
              {t(c.title)}
            </button>
          </li>
        ))}
      </ol>
      <label className="mx-5 mb-5 mt-3 flex cursor-pointer items-start gap-2 border-t border-white/10 pt-3 text-xs text-white/75">
        <input type="checkbox" checked={s.background} onChange={(e) => setMusicBackground(e.target.checked)} className="mt-0.5 accent-[#e8c06a]" />
        <span>{t("Keep playing in the background")}<span className="block text-white/50">{t("Carry on while you use other apps or tabs, or lock your phone.")}</span></span>
      </label>
    </div>
  );
}
