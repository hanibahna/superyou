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

// ── Christmas playlist ───────────────────────────────────────────────────────
// Full-length recorded instrumental carols (public/audio/carols/*.m4a, from Pixabay under its content licence,
// see music-credits.md; the melodies are public domain). One track after another, on a plain <audio> element so it can keep playing with the screen
// locked or in another tab (if the shopper chooses), with lock-screen / media-key controls.
export const PLAYLIST = [
  { id: "jingle-bells", title: "Jingle Bells", beat: 0.29 },
  { id: "silent-night", title: "Silent Night", beat: 0.4 },
  { id: "deck-the-halls", title: "Deck the Halls", beat: 0.28 },
  { id: "hark-the-herald", title: "Hark! The Herald Angels Sing", beat: 0.4 },
  { id: "we-wish-you", title: "We Wish You a Merry Christmas", beat: 0.36 },
  { id: "the-first-noel", title: "The First Noel", beat: 0.34 },
  { id: "good-king-wenceslas", title: "Good King Wenceslas", beat: 0.32 },
  { id: "angels-we-have-heard", title: "Angels We Have Heard on High", beat: 0.34 },
  { id: "o-come-all-ye-faithful", title: "O Come, All Ye Faithful", beat: 0.4 },
  { id: "joy-to-the-world", title: "Joy to the World", beat: 0.4 },
  { id: "god-rest-ye", title: "God Rest Ye Merry, Gentlemen", beat: 0.36 },
  { id: "o-christmas-tree", title: "O Christmas Tree", beat: 0.46 },
  { id: "carol-of-the-bells", title: "Carol of the Bells", beat: 0.3 },
  { id: "o-little-town", title: "O Little Town of Bethlehem", beat: 0.46 },
  { id: "ding-dong", title: "Ding Dong Merrily on High", beat: 0.36 },
  { id: "away-in-a-manger", title: "Away in a Manger", beat: 0.46 },
  { id: "we-three-kings", title: "We Three Kings", beat: 0.4 },
  { id: "jolly-old-st-nick", title: "Jolly Old Saint Nicholas", beat: 0.36 },
  { id: "it-came-upon", title: "It Came Upon the Midnight Clear", beat: 0.44 },
  { id: "o-holy-night", title: "O Holy Night", beat: 0.4 },
  { id: "what-child", title: "What Child Is This", beat: 0.4 },
  { id: "holly-and-ivy", title: "The Holly and the Ivy", beat: 0.38 },
  { id: "o-come-emmanuel", title: "O Come, O Come, Emmanuel", beat: 0.46 },
  { id: "bleak-midwinter", title: "In the Bleak Midwinter", beat: 0.4 },
  { id: "sugar-plum-fairy", title: "Dance of the Sugar Plum Fairy", beat: 0.4 },
  { id: "ave-maria", title: "Ave Maria", beat: 0.4 },
  { id: "coventry-carol", title: "Coventry Carol", beat: 0.48 },
  { id: "go-tell-it", title: "Go Tell It on the Mountain", beat: 0.4 },
  { id: "nutcracker-march", title: "March from The Nutcracker", beat: 0.4 },
  { id: "auld-lang-syne", title: "Auld Lang Syne", beat: 0.42 },
] as const;
const MKEY = "xmas-music";
const TKEY = "xmas-music-track";
const BGKEY = "xmas-music-bg";
const VOL = 0.55;
let audio: HTMLAudioElement | null = null;
let wanted = false; // playing, or should be once the tab is visible again
let track = 0;
let fadeTimer: ReturnType<typeof setInterval> | null = null;

/** "on" / "off" once the shopper has chosen; null before. */
export const musicPref = (): "on" | "off" | null => { try { const v = localStorage.getItem(MKEY); return v === "on" || v === "off" ? v : null; } catch { return null; } };
/** Keep playing when the tab is hidden / the phone is locked (the shopper's choice, off by default). */
export const musicBackground = () => { try { return localStorage.getItem(BGKEY) === "on"; } catch { return false; } };
export function setMusicBackground(on: boolean) {
  try { localStorage.setItem(BGKEY, on ? "on" : "off"); } catch { /* private mode */ }
  emit();
}
export const musicPlaying = () => wanted;
export const currentTrack = () => track;
const MUTEKEY = "xmas-music-mute";
/** Muted: the playlist keeps its place and carries on silently (not the same as pause). */
export const musicMuted = () => { try { return localStorage.getItem(MUTEKEY) === "on"; } catch { return false; } };
export function setMusicMuted(on: boolean) {
  try { localStorage.setItem(MUTEKEY, on ? "on" : "off"); } catch { /* private mode */ }
  if (audio) audio.muted = on;
  emit();
}
/** Where the current carol is (seconds), for the dance show. */
export const musicTime = () => audio?.currentTime ?? 0;
/** Jump within the current track (the show uses it if the first seek didn't take). */
export function seekMusic(at: number) { try { if (audio) audio.currentTime = at; } catch { /* not ready */ } }
export const musicLength = () => (audio && isFinite(audio.duration) ? audio.duration : 0);
export type MusicState = { on: boolean; track: number; background: boolean; muted: boolean };
const state = (): MusicState => ({ on: wanted, track, background: musicBackground(), muted: musicMuted() });
function emit() {
  window.dispatchEvent(new CustomEvent("xmas-music", { detail: wanted }));
  window.dispatchEvent(new CustomEvent("xmas-music-state", { detail: state() }));
}
export const musicState = state;

function fadeTo(v: number, ms: number, then?: () => void) {
  if (!audio) return;
  if (fadeTimer) clearInterval(fadeTimer);
  const a = audio, from = a.volume, steps = Math.max(1, Math.round(ms / 50));
  let k = 0;
  fadeTimer = setInterval(() => {
    k++;
    try { a.volume = Math.min(1, Math.max(0, from + (v - from) * (k / steps))); } catch { /* iOS: volume is read-only */ }
    if (k >= steps) { clearInterval(fadeTimer!); fadeTimer = null; then?.(); }
  }, 50);
}

function mediaSession() {
  const ms = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
  if (!ms) return;
  try {
    ms.metadata = new MediaMetadata({ title: PLAYLIST[track].title, artist: "SuperYou Christmas", album: "Christmas instrumentals", artwork: [{ src: "/apple-icon.png", sizes: "180x180", type: "image/png" }] });
    ms.setActionHandler("play", () => { startMusic(true); });
    ms.setActionHandler("pause", () => { stopMusic(true); });
    ms.setActionHandler("nexttrack", () => { playTrack(track + 1); });
    ms.setActionHandler("previoustrack", () => { playTrack(track - 1); });
  } catch { /* older browsers */ }
}

function ensureAudio() {
  if (typeof window === "undefined") return null;
  if (!audio) {
    try { track = Math.min(PLAYLIST.length - 1, Math.max(0, Number(localStorage.getItem(TKEY)) || 0)); } catch { /* private mode */ }
    audio = new Audio(`/audio/carols/${PLAYLIST[track].id}.m4a`);
    audio.preload = "auto";
    audio.volume = 0;
    audio.muted = musicMuted();
    audio.addEventListener("ended", () => { if (wanted && audio!.src.includes("/audio/carols/")) playTrack(track + 1); });
    document.addEventListener("visibilitychange", () => {
      if (!audio) return;
      if (document.hidden && !musicBackground()) audio.pause();
      else if (!document.hidden && wanted && audio.paused) audio.play().catch(() => null);
    });
  }
  return audio;
}

export async function startMusic(remember = false, fadeMs = 2500) {
  if (remember) try { localStorage.setItem(MKEY, "on"); } catch { /* private mode */ }
  const a = ensureAudio();
  if (!a) return false;
  wanted = true;
  emit();
  try { await a.play(); } catch { wanted = false; emit(); return false; } // before the first tap most browsers say no
  if (!wanted) return false;
  mediaSession();
  if (navigator.mediaSession) navigator.mediaSession.playbackState = "playing";
  fadeTo(VOL, fadeMs);
  return true;
}

export function stopMusic(remember = false, fadeMs = 800) {
  if (remember) try { localStorage.setItem(MKEY, "off"); } catch { /* private mode */ }
  wanted = false;
  emit();
  if (!audio) return;
  if (navigator.mediaSession) navigator.mediaSession.playbackState = "paused";
  const a = audio;
  fadeTo(0, fadeMs, () => { if (!wanted) a.pause(); });
  setTimeout(() => { if (!wanted) a.pause(); }, fadeMs + 200); // iOS ignores volume: pause anyway
}

/** Jump to a track (wraps around) and play it. */
export function playTrack(i: number) {
  const a = ensureAudio();
  if (!a) return;
  track = (i + PLAYLIST.length) % PLAYLIST.length;
  try { localStorage.setItem(TKEY, String(track)); } catch { /* private mode */ }
  setRate(a, 1);
  a.src = `/audio/carols/${PLAYLIST[track].id}.m4a`;
  try { a.volume = 0; } catch { /* iOS */ }
  startMusic(true);
  emit();
}

function setRate(a: HTMLAudioElement, rate: number) {
  // rate above 1 with pitch not preserved = brighter, higher and a little quicker (for the dance show)
  const x = a as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean };
  x.preservesPitch = x.webkitPreservesPitch = x.mozPreservesPitch = rate === 1;
  a.defaultPlaybackRate = rate; a.playbackRate = rate;
}
/** For the dance show: play track i from `at` seconds, at `rate` (higher pitch, quicker). Doesn't change what the shopper chose for music. */
export function playTrackFrom(i: number, at: number, rate: number) {
  const a = ensureAudio();
  if (!a) return;
  track = (i + PLAYLIST.length) % PLAYLIST.length;
  a.src = `/audio/carols/${PLAYLIST[track].id}.m4a`;
  setRate(a, rate);
  if (at > 0) a.addEventListener("loadedmetadata", () => { try { a.currentTime = at; } catch { /* not seekable yet */ } }, { once: true });
  try { a.volume = 0; } catch { /* iOS */ }
  startMusic(false, 400);
  emit();
}
/** Back to normal speed and pitch (after the show). */
export function resetMusicRate() { if (audio) setRate(audio, 1); }
/** The dance show's own mix (fast, high and bright), on the same player so mute and the lock-screen controls still work. */
export function playShowMix(src: string, at: number) {
  const a = ensureAudio();
  if (!a) return;
  setRate(a, 1);
  a.src = at > 0 ? `${src}#t=${at}` : src; // the #t fragment starts playback there even where an early seek is ignored
  if (at > 0) a.addEventListener("loadedmetadata", () => { try { a.currentTime = at; } catch { /* not seekable yet */ } }, { once: true });
  try { a.volume = 0; } catch { /* iOS */ }
  startMusic(false, 300);
}
/** After the show: the player goes back to the playlist carol it was on, paused. */
export function endShowMix() {
  wanted = false; emit();
  const a = audio;
  if (!a) return;
  fadeTo(0, 500, () => { a.pause(); a.src = `/audio/carols/${PLAYLIST[track].id}.m4a`; });
  setTimeout(() => { if (!wanted && !a.src.includes("/audio/carols/")) { a.pause(); a.src = `/audio/carols/${PLAYLIST[track].id}.m4a`; } }, 800);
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
  // 6 Hark! The Herald Angels Sing
  { beat: 0.26, bar: 4, mel: "D4:1 G4:1 G4:1.5 F#4:.5 G4:1 B4:1 B4:1 A4:1 D5:1 D5:1 D5:1.5 C5:.5 B4:1 A4:1 B4:2 D4:1 G4:1 G4:1.5 F#4:.5 G4:1 B4:1 B4:1 A4:1 D5:1 A4:1 A4:1.5 F#4:.5 F#4:1 E4:1 D4:2", bass: "G2 G2 D3 G2 G2 G2 D3 D3" },
  // 7 Good King Wenceslas (a march)
  { beat: 0.24, bar: 4, mel: "G4:1 G4:1 G4:1 A4:1 G4:1 G4:1 D4:2 E4:1 D4:1 E4:1 F#4:1 G4:2 G4:2 D5:1 C5:1 B4:1 A4:1 B4:1 A4:1 G4:2 E4:1 D4:1 E4:1 F#4:1 G4:2 G4:2", bass: "G2 G2 C3 G2 G2 G2 C3 G2" },
  // 8 Angels We Have Heard on High: the Gloria
  { beat: 0.22, bar: 4, mel: "C5:2 D5:.5 C5:.5 A#4:.5 A4:.5 A#4:2 C5:.5 A#4:.5 A4:.5 G4:.5 A4:2 A#4:.5 A4:.5 G4:.5 F4:.5 G4:1.5 C4:.5 C4:2 F4:1 G4:1 A4:1 A#4:1 A4:2 G4:2 F4:4", bass: "F2 A#2 F2 C3 F2 C3 F2" },
  // 9 The First Noel: the refrain (a waltz)
  { beat: 0.26, bar: 3, mel: "F#4:.5 E4:.5 D4:1.5 E4:.5 F#4:.5 G4:.5 A4:2 D5:.5 C#5:.5 B4:2 B4:1 A4:3 D5:1 C#5:1 B4:1 A4:1 B4:1 C#5:1 D5:1 A4:1 G4:1 F#4:3", bass: "D3 D3 G2 D3 D3 G2 D3 A2 D3" },
  // 10 We Wish You a Merry Christmas: "Good tidings" (bright and quick)
  { beat: 0.26, bar: 3, mel: "D4:1 G4:1 G4:1 G4:1 F#4:2 F#4:1 G4:1 F#4:1 E4:1 D4:2 A4:1 B4:1 A4:1 G4:1 D5:1 D4:1 D4:.5 D4:.5 E4:1 A4:1 F#4:1 G4:3", bass: "D3 G2 D3 C3 D3 G2 D3 C3 G2" },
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
