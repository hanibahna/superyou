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
  // Before the visitor's first tap most browsers keep sound off: the audio "plays" silently. Report it.
  if (wanted && c.state !== "running") { audio.pause(); wanted = false; emitMusic(false); return false; }
  if (!wanted || !mgain) return false;
  const t = c.currentTime;
  mgain.gain.cancelScheduledValues(t);
  mgain.gain.setValueAtTime(mgain.gain.value, t);
  mgain.gain.linearRampToValueAtTime(0.32, t + 3);
  return true;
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

// ── Dance jingles ────────────────────────────────────────────────────────────
// Short, upbeat versions of public-domain carols for "Make it dance". Played on bells with sleigh bells on
// the beat and a soft bass. Returns how long the tune lasts (seconds) so the dance can follow it.
const PC: Record<string, number> = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const fq = (n: string) => 440 * 2 ** ((PC[n.slice(0, -1)] + 12 * (Number(n.slice(-1)) + 1) - 69) / 12);
type Tune = { beat: number; bar: number; mel: string; bass: string };
export const TUNES: Tune[] = [
  // 0 Jingle Bells
  { beat: 0.25, bar: 4, mel: "B4:1 B4:1 B4:2 B4:1 B4:1 B4:2 B4:1 D5:1 G4:1.5 A4:.5 B4:4 C5:1 C5:1 C5:1.5 C5:.5 C5:1 B4:1 B4:1 B4:.5 B4:.5 D5:1 D5:1 C5:1 A4:1 G4:4", bass: "G2 G2 G2 G2 C3 G2 D3 G2" },
  // 1 We Wish You a Merry Christmas
  { beat: 0.3, bar: 3, mel: "D4:1 G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 E4:1 E4:1 E4:1 A4:1 A4:.5 B4:.5 A4:.5 G4:.5 F#4:1 D4:1 D4:1 B4:1 B4:.5 C5:.5 B4:.5 A4:.5 G4:1 E4:1 D4:.5 D4:.5 E4:1 A4:1 F#4:1 G4:3", bass: "D3 G2 C3 D3 D3 E3 C3 D3 G2" },
  // 2 Deck the Halls
  { beat: 0.24, bar: 4, mel: "G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2 R:2 G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 E4:1 D4:1 C4:4", bass: "C3 C3 G2 C3 C3 C3 F2 G2 C3" },
  // 3 Joy to the World
  { beat: 0.34, bar: 2, mel: "C5:1 B4:.75 A4:.25 G4:1.5 F4:.5 E4:1 D4:1 C4:1.5 G4:.5 A4:1.5 A4:.5 B4:1.5 B4:.5 C5:4", bass: "C3 E3 G2 C3 F2 G2 C3 C3" },
  // 4 Jingle Bells, the chorus up a fourth, quicker
  { beat: 0.22, bar: 4, mel: "E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2", bass: "C3 C3 C3 C3 F2 C3 G2 G2" },
  // 5 Silent Night (gentle)
  { beat: 0.3, bar: 6, mel: "G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3", bass: "C3 C3 G2 C3" },
];

function bellAt(c: AudioContext, out: AudioNode, f: number, at: number, vol: number, len: number) {
  for (const [r, g, d] of [[1, 1, len], [2, 0.4, len * 0.6], [2.76, 0.25, len * 0.4], [5.4, 0.1, len * 0.25]] as const) {
    const o = c.createOscillator(), v = c.createGain();
    o.frequency.value = f * r;
    v.gain.setValueAtTime(0, at);
    v.gain.linearRampToValueAtTime(vol * g, at + 0.004);
    v.gain.exponentialRampToValueAtTime(0.0001, at + d);
    o.connect(v).connect(out); o.start(at); o.stop(at + d + 0.05);
  }
}

/** Play tune i; returns its length in seconds (0 if sound can't play). Plays even when effects are muted: the shopper asked for it. */
export function playTune(i: number): { secs: number; beat: number } {
  const tn = TUNES[i % TUNES.length];
  const c = rawCtx();
  let beats = 0;
  const notes = tn.mel.split(" ").map((tok) => { const [n, d] = tok.split(":"); const at = beats; beats += Number(d); return { n, d: Number(d), at }; });
  const secs = beats * tn.beat;
  if (!c || !master) return { secs, beat: tn.beat };
  const out = c.createGain();
  out.gain.value = 1.4;
  out.connect(master);
  const t0 = c.currentTime + 0.08;
  for (const { n, d, at } of notes) if (n !== "R") bellAt(c, out, fq(n), t0 + at * tn.beat, 0.4, Math.max(0.6, d * tn.beat * 2));
  // sleigh bells on every beat, bass on each bar
  const n = c.createBuffer(1, Math.floor(c.sampleRate * 0.2), c.sampleRate);
  const data = n.getChannelData(0);
  for (let k = 0; k < data.length; k++) data[k] = (Math.random() * 2 - 1) * Math.exp(-k / (c.sampleRate * 0.035));
  for (let b = 0; b < Math.ceil(beats); b++) {
    const src = c.createBufferSource(); src.buffer = n;
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 7000; bp.Q.value = 1.3;
    const g = c.createGain(); g.gain.value = b % tn.bar === 0 ? 0.4 : 0.22;
    src.connect(bp).connect(g).connect(out); src.start(t0 + b * tn.beat);
  }
  tn.bass.split(" ").forEach((note, k) => {
    const at = t0 + k * tn.bar * tn.beat;
    if (k * tn.bar >= beats) return;
    const o = c.createOscillator(), v = c.createGain();
    o.type = "triangle"; o.frequency.value = fq(note);
    v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(0.35, at + 0.01); v.gain.exponentialRampToValueAtTime(0.001, at + tn.bar * tn.beat * 0.95);
    o.connect(v).connect(out); o.start(at); o.stop(at + tn.bar * tn.beat);
  });
  return { secs, beat: tn.beat };
}
