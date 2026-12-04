"use client";

// Christmas sounds, made in the browser with Web Audio (no files to download). Browsers only allow sound
// after the shopper taps or clicks, so every sound here answers a tap. Shoppers can mute with the bell button.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const KEY = "xmas-sound";

export const soundOn = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } };
export function setSound(on: boolean) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent("xmas-sound", { detail: on }));
}

function rawCtx() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.22;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => null);
  return ctx;
}
function ac() {
  if (typeof window === "undefined" || !soundOn() || document.documentElement.dataset.xmasSound !== "1") return null;
  return rawCtx();
}

/** A bell note: a few inharmonic partials that ring and fade, like a small glass/brass bell. */
function bell(c: AudioContext, freq: number, at: number, vol = 0.5, len = 1.6) {
  const parts: [number, number, number][] = [[1, 1, len], [2.0, 0.45, len * 0.7], [2.76, 0.32, len * 0.5], [5.4, 0.16, len * 0.3], [8.93, 0.06, len * 0.18]];
  for (const [ratio, g, d] of parts) {
    const o = c.createOscillator();
    const v = c.createGain();
    o.type = "sine";
    o.frequency.value = freq * ratio;
    v.gain.setValueAtTime(0, at);
    v.gain.linearRampToValueAtTime(vol * g, at + 0.005);
    v.gain.exponentialRampToValueAtTime(0.0001, at + d);
    o.connect(v).connect(master!);
    o.start(at);
    o.stop(at + d + 0.05);
  }
}

/** One shake of sleigh bells: a cluster of tiny jingles (bright filtered noise + high metallic pings). */
function shake(c: AudioContext, at: number, vol = 0.5) {
  const n = c.createBuffer(1, Math.floor(c.sampleRate * 0.25), c.sampleRate);
  const d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.045));
  const src = c.createBufferSource();
  src.buffer = n;
  const hp = c.createBiquadFilter();
  hp.type = "bandpass"; hp.frequency.value = 7200; hp.Q.value = 1.4;
  const g = c.createGain();
  g.gain.value = vol * 0.9;
  src.connect(hp).connect(g).connect(master!);
  src.start(at);
  for (let i = 0; i < 4; i++) {
    const o = c.createOscillator(), v = c.createGain();
    o.type = "triangle";
    o.frequency.value = 4200 + Math.random() * 2600;
    const t = at + Math.random() * 0.06;
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(vol * 0.12, t + 0.003);
    v.gain.exponentialRampToValueAtTime(0.0001, t + 0.12 + Math.random() * 0.1);
    o.connect(v).connect(master!);
    o.start(t); o.stop(t + 0.3);
  }
}

/** Add to bag: a little sleigh-bell jingle. */
export function jingle() {
  const c = ac(); if (!c) return;
  const t = c.currentTime + 0.01;
  shake(c, t, 0.5); shake(c, t + 0.13, 0.35); shake(c, t + 0.26, 0.45);
  bell(c, 1568, t + 0.02, 0.18, 0.9); // G6 sparkle
}

/** Found a hidden gift: a rising three-bell chime. */
export function chime() {
  const c = ac(); if (!c) return;
  const t = c.currentTime + 0.01;
  [1046.5, 1318.5, 1568].forEach((f, i) => bell(c, f, t + i * 0.11, 0.42, 1.8));
  shake(c, t + 0.05, 0.25);
}

/** Unwrapped the code: a festive flourish. */
export function fanfare() {
  const c = ac(); if (!c) return;
  const t = c.currentTime + 0.01;
  [784, 988, 1175, 1568, 1976].forEach((f, i) => bell(c, f, t + i * 0.08, 0.36, 2));
  [0, 0.15, 0.3, 0.45].forEach((d) => shake(c, t + d, 0.35));
}

/** "Jingle Bells" (Pierpont, 1857, public domain): the first line, on bells, with sleigh bells on the beat. */
export function jingleBells() {
  const c = ac(); if (!c) return;
  const E = 659.25, G = 783.99, C = 523.25, D = 587.33;
  // jin-gle bells, jin-gle bells, jin-gle all the way
  const notes: [number, number][] = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4]];
  const beat = 0.24;
  let t = c.currentTime + 0.05;
  for (const [f, b] of notes) { bell(c, f, t, 0.4, Math.max(0.7, b * beat * 2.2)); t += b * beat; }
  for (let i = 0; i < 16; i++) shake(c, c.currentTime + 0.05 + i * beat, i % 2 ? 0.18 : 0.3);
}

// ── Background carols ─────────────────────────────────────────────────────────
// Gentle instrumental carols on a loop (public/audio/xmas-carols.m4a, made for us). Soft volume, slow fade in/out.
const MKEY = "xmas-music";
const SRC = "/audio/xmas-carols.m4a";
let audio: HTMLAudioElement | null = null;
let mgain: GainNode | null = null;
let wanted = false; // playing, or should be once the tab is visible again

/** "on" / "off" once the shopper has chosen; null before. */
export const musicPref = (): "on" | "off" | null => { try { const v = localStorage.getItem(MKEY); return v === "on" || v === "off" ? v : null; } catch { return null; } };
const emitMusic = (on: boolean) => window.dispatchEvent(new CustomEvent("xmas-music", { detail: on }));
export const musicPlaying = () => wanted;

export async function startMusic(remember = false) {
  if (remember) try { localStorage.setItem(MKEY, "on"); } catch { /* private mode */ }
  const c = rawCtx();
  if (!c) return;
  if (!audio) {
    audio = new Audio(SRC);
    audio.loop = true;
    audio.preload = "auto";
    const node = c.createMediaElementSource(audio);
    mgain = c.createGain();
    mgain.gain.value = 0;
    node.connect(mgain).connect(c.destination);
    if (!document.documentElement.dataset.xmasMusicVis) {
      document.documentElement.dataset.xmasMusicVis = "1";
      document.addEventListener("visibilitychange", () => {
        if (!audio) return;
        if (document.hidden) audio.pause();
        else if (wanted) audio.play().catch(() => null);
      });
    }
  }
  wanted = true;
  emitMusic(true);
  await c.resume().catch(() => null);
  await audio.play().catch(() => { wanted = false; emitMusic(false); });
  if (!wanted || !mgain) return;
  const t = c.currentTime;
  mgain.gain.cancelScheduledValues(t);
  mgain.gain.setValueAtTime(mgain.gain.value, t);
  mgain.gain.linearRampToValueAtTime(0.32, t + 3);
}

export function stopMusic(remember = false) {
  if (remember) try { localStorage.setItem(MKEY, "off"); } catch { /* private mode */ }
  wanted = false;
  emitMusic(false);
  if (!audio || !mgain || !ctx) return;
  const t = ctx.currentTime;
  mgain.gain.cancelScheduledValues(t);
  mgain.gain.setValueAtTime(mgain.gain.value, t);
  mgain.gain.linearRampToValueAtTime(0, t + 0.9);
  const a = audio;
  setTimeout(() => { if (!wanted) a.pause(); }, 1000);
}
