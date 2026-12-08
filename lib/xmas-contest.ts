import "server-only";

// Daily bell contest (Christmas show), top 10 scoreboard. Anyone can play any carol for fun; to play for the day's prize a shopper
// picks a name for the scoreboard and proves a WhatsApp number with a code. Everyone in the contest plays the
// same "carol of the day" at the Short length, 3 tries a day, best score counts. Scores are checked here: each
// try is started on the server, must last as long as the carol, and the taps must fit the carol's bars.
// At midnight Beirut time the day's top score wins (ties: whoever got there first); one win per number for the
// whole contest. The winner picks one ornament (product) from the show's tree.

import { randomBytes, randomInt, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import cues from "@/lib/dance-cues.json";
import { normPhone } from "@/lib/wa";
import { beirutDay, isLive } from "@/lib/xmas";
import { getXmas, xmasPublic } from "@/lib/xmas-store";

export const CONTEST_CAROLS = ["jingle-bells", "deck-the-halls", "we-wish-you", "joy-to-the-world", "carol-of-the-bells"] as const;
const TRIES = 3;
const DAYS40 = 40 * 86400;

const K = {
  verify: (rid: string) => `xc:v:${rid}`,
  session: (t: string) => `xc:s:${t}`,
  player: (phone: string) => `xc:p:${phone}`,
  tries: (day: string, phone: string) => `xc:t:${day}:${phone}`,
  attempt: (id: string) => `xc:a:${id}`,
  board: (day: string) => `xc:b:${day}`,
  bestAt: (day: string) => `xc:ba:${day}`,
  winner: (day: string) => `xc:w:${day}`,
  winners: "xc:winners",
  days: "xc:days",
};

export type Player = { phone: string; name: string; consent: boolean; joinedAt: string };
export type Winner = { day: string; phone: string; name: string; bells: number; at: string; pick?: { href: string; alt: string; at: string; contact?: string } };

const today = () => beirutDay();
const dayBefore = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
export const carolOfDay = (day = today()) => CONTEST_CAROLS[Math.floor(Date.parse(`${day}T00:00:00Z`) / 864e5) % CONTEST_CAROLS.length];

/** The contest runs while Christmas mode is on, the show is on, and it isn't past 24 December. */
export async function contestOn() {
  const x = await getXmas();
  const d = today();
  return isLive(x) && x.dance.enabled && (x.contest?.enabled ?? true) && d.slice(5) <= "12-24" && d.slice(5) >= "12-01";
}

// ── Names for the scoreboard ──
const BAD = /(fuck|shit|bitch|dick|cunt|porn|sex|nazi|kuss|sharmout|ayr|neek|kos\b|zeb)/i;
export function cleanName(raw: string): string | null {
  const n = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  if (n.length < 2 || n.length > 16) return null;
  if (!/^[\p{L}\p{N} ._-]+$/u.test(n) || BAD.test(n)) return null;
  return n;
}

// ── WhatsApp check ──
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

/** Step 1: name + number. A 6-digit code goes to that WhatsApp (code template when approved, else a plain
 *  message); the card also offers "message us" so we can reply with the code inside WhatsApp's 24 h window. */
/** Email players are kept under "mail:<address>" in the same slot WhatsApp players use for their number. */
export const isMail = (id: string) => id.startsWith("mail:");
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const maskMail = (e: string) => { const [u, d] = e.split("@"); return `${u.slice(0, 2)}…@${d}`; };

export async function startVerify(input: { name: string; phone?: string; email?: string; consent: boolean; remind?: boolean }) {
  const name = cleanName(input.name);
  if (!name) return { error: "Choose a name of 2 to 16 letters or numbers, nothing rude" } as const;
  if (!input.consent) return { error: "Please accept the contest terms to play for the prize" } as const;
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const rid = randomBytes(3).toString("hex").toUpperCase();
  // Email (the default): the code goes by email.
  if (input.email !== undefined) {
    const email = input.email.trim().toLowerCase();
    if (!EMAIL.test(email)) return { error: "Please enter a valid email address" } as const;
    const id = `mail:${email}`;
    await db.cmd(["SET", K.verify(rid), JSON.stringify({ phone: id, email, name, consent: true, remind: false, code: hash(code), tries: 0, plain: code }), "EX", "900"]);
    const { sendEmail } = await import("@/lib/email");
    const ok = await sendEmail(email, `Your SuperYou bell contest code: ${code}`, `Hi ${name},\n\nYour code for the SuperYou Christmas bell contest is: ${code}\n\nType it on the contest card to play for today's prize. It works for 15 minutes.\n\nIf you didn't ask for this code, you can ignore this email.\n\nMerry Christmas from SuperYou\nhttps://www.superyoulb.com`);
    if (!ok) return { error: "We couldn't send the email just now. Please try again in a minute." } as const;
    return { rid, sent: true, via: "email", phoneEnd: maskMail(email), waNumber: "" } as const;
  }
  // WhatsApp: a code template when approved, else a plain message; the card also offers "message us".
  const phone = normPhone(input.phone ?? "");
  if (!phone || phone.length < 10) return { error: "Please enter a valid WhatsApp number" } as const;
  await db.cmd(["SET", K.verify(rid), JSON.stringify({ phone, name, consent: true, remind: !!input.remind, code: hash(code), tries: 0, plain: code }), "EX", "900"]);
  const wap = await import("@/lib/waprice");
  const text = `🔔 Your SuperYou bell contest code: *${code}*\n\nType it on the contest card to play for today's prize. It works for 15 minutes.`;
  const via = await wap.pushCode(phone, code, text, "xmas-contest", name, `Bell contest code ${code}`).catch(() => null);
  return { rid, sent: via === "template" || via === "chat", via: "whatsapp", phoneEnd: phone.slice(-3), waNumber: wap.waNumber() } as const;
}

/** Webhook: "BL-XXXXXX" from the card's tap-to-WhatsApp button → we reply with the code (the number that
 *  writes to us becomes the one that plays). */
export async function contestTap(from: string, text: string): Promise<boolean> {
  const m = text.match(/\bBL-([A-F0-9]{6})\b/i);
  if (!m) return false;
  const raw = await db.cmd<string | null>(["GET", K.verify(m[1].toUpperCase())]).catch(() => null);
  if (!raw) return false;
  const v = JSON.parse(raw) as { phone: string; name: string; plain: string };
  const sender = normPhone(from) || from;
  if (sender !== v.phone) await db.cmd(["SET", K.verify(m[1].toUpperCase()), JSON.stringify({ ...v, phone: sender }), "KEEPTTL"]).catch(() => null);
  const { sendText } = await import("@/lib/whatsapp");
  await sendText(sender, `🔔 Your SuperYou bell contest code: *${v.plain}*\n\nType it on the contest card to play for today's prize. It works for 15 minutes.`, "xmas-contest");
  return true;
}

/** Step 2: the code from WhatsApp → a session (cookie) for this number, 30 days. */
export async function checkVerify(rid: string, code: string) {
  const key = K.verify(rid.toUpperCase());
  const raw = await db.cmd<string | null>(["GET", key]);
  if (!raw) return { error: "That code has expired. Ask for a new one." } as const;
  const v = JSON.parse(raw) as { phone: string; name: string; consent: boolean; remind?: boolean; code: string; tries: number };
  if (v.tries >= 5) return { error: "Too many wrong codes. Ask for a new one." } as const;
  if (hash(code.trim()) !== v.code) {
    await db.cmd(["SET", key, JSON.stringify({ ...v, tries: v.tries + 1 }), "KEEPTTL"]);
    return { error: "That isn't the code we sent. Check WhatsApp and try again." } as const;
  }
  await db.cmd(["DEL", key]);
  const old = await getPlayer(v.phone);
  const p: Player = { phone: v.phone, name: v.name, consent: true, joinedAt: old?.joinedAt ?? new Date().toISOString() };
  const token = randomBytes(18).toString("base64url");
  await db.pipeline([["SET", K.player(v.phone), JSON.stringify(p), "EX", String(DAYS40)], ["SET", K.session(token), v.phone, "EX", String(30 * 86400)]]);
  if (!isMail(v.phone)) {
    const wa = await import("@/lib/whatsapp");
    await wa.upsertContact({ phone: v.phone, name: v.name, source: "Bell contest", updates: true, ...(v.remind ? { tags: ["bells"] } : {}) }).catch(() => {});
  }
  return { token, player: p } as const;
}

export async function getPlayer(phone: string): Promise<Player | null> {
  const raw = await db.cmd<string | null>(["GET", K.player(phone)]).catch(() => null);
  return raw ? (JSON.parse(raw) as Player) : null;
}
export async function sessionPlayer(token?: string): Promise<Player | null> {
  if (!token || token.length < 20) return null;
  const phone = await db.cmd<string | null>(["GET", K.session(token)]).catch(() => null);
  return phone ? getPlayer(phone) : null;
}
export async function rename(p: Player, raw: string) {
  const name = cleanName(raw);
  if (!name) return { error: "Choose a name of 2 to 16 letters or numbers, nothing rude" } as const;
  await db.cmd(["SET", K.player(p.phone), JSON.stringify({ ...p, name }), "EX", String(DAYS40)]);
  return { name } as const;
}

// ── The carol's limits: how long a Short show lasts and how many bells it can throw ──
type Timing = { b: number[]; d: number[] };
const maps = new Map<string, Timing>();
async function timing(carol: string): Promise<Timing> {
  if (!maps.has(carol)) maps.set(carol, JSON.parse(await readFile(path.join(process.cwd(), "public/audio/dance", `${carol}.json`), "utf8")) as Timing);
  return maps.get(carol)!;
}
export async function limits(carol: string) {
  const [start, , end] = (cues as unknown as Record<string, number[]>)[carol];
  const m = await timing(carol);
  const bars = m.d.filter((i) => m.b[i] >= start && m.b[i] <= end).length;
  return { seconds: end - start, maxBells: bars + 2 };
}

// ── Tries ──
export async function triesLeft(phone: string, day = today()) {
  const used = Number((await db.cmd<string | null>(["GET", K.tries(day, phone)]).catch(() => "0")) ?? 0);
  return Math.max(0, TRIES - used);
}

export async function startTry(p: Player) {
  if (!(await contestOn())) return { error: "The bell contest isn't running right now" } as const;
  const day = today();
  const used = await db.cmd<number>(["INCR", K.tries(day, p.phone)]);
  if (used === 1) await db.cmd(["EXPIRE", K.tries(day, p.phone), String(2 * 86400)]);
  if (used > TRIES) return { error: "You've used your 3 tries today. Come back tomorrow!" } as const;
  const carol = carolOfDay(day);
  const id = randomBytes(9).toString("base64url");
  await db.cmd(["SET", K.attempt(id), JSON.stringify({ phone: p.phone, day, carol, at: Date.now() }), "EX", "3600"]);
  return { id, carol, left: TRIES - used } as const;
}

/** A finished try. Checks: started here, by this number, today; lasted the carol's length; taps fit the bars. */
export async function finishTry(p: Player, input: { id: string; rung: number; total: number; taps: number[] }) {
  const key = K.attempt(input.id);
  const raw = await db.cmd<string | null>(["GET", key]);
  if (!raw) return { error: "This try has expired" } as const;
  await db.cmd(["DEL", key]);
  const a = JSON.parse(raw) as { phone: string; day: string; carol: string; at: number };
  if (a.phone !== p.phone) return { error: "This try belongs to another player" } as const;
  const lim = await limits(a.carol);
  const took = (Date.now() - a.at) / 1000;
  const taps = [...input.taps].sort((x, y) => x - y);
  const fair =
    took >= lim.seconds - 4 && took <= lim.seconds + 900 &&
    input.rung === taps.length && input.rung <= input.total && input.total <= lim.maxBells &&
    taps.every((t, i) => t >= 0 && t <= lim.seconds + 8 && (i === 0 || t - taps[i - 1] >= 0.15));
  if (!fair) return { error: "This score couldn't be checked, so it doesn't count. Please play the whole carol." } as const;
  const bells = input.rung;
  const now = Date.now();
  // Higher bells first; equal bells: whoever got there first (a smaller time scores higher).
  const secs = Math.floor((now - Date.parse(`${a.day}T00:00:00+02:00`)) / 1000);
  const score = bells * 1e6 + (999_999 - Math.min(999_999, Math.max(0, secs)));
  const prev = await db.cmd<string | null>(["ZSCORE", K.board(a.day), p.phone]);
  if (!prev || Number(prev) < score) {
    await db.pipeline([["ZADD", K.board(a.day), String(score), p.phone], ["EXPIRE", K.board(a.day), String(DAYS40)], ["SADD", K.days, a.day]]);
  }
  const best = Math.floor(Number((await db.cmd<string | null>(["ZSCORE", K.board(a.day), p.phone])) ?? score) / 1e6);
  const rank = (await db.cmd<number | null>(["ZREVRANK", K.board(a.day), p.phone])) ?? null;
  return { bells, best, rank: rank === null ? null : rank + 1, left: await triesLeft(p.phone, a.day) } as const;
}

// ── Scoreboard and winners ──
async function top(day: string, n: number) {
  const raw = (await db.cmd<string[]>(["ZREVRANGE", K.board(day), "0", String(n - 1), "WITHSCORES"]).catch(() => [])) ?? [];
  const rows: { phone: string; bells: number }[] = [];
  for (let i = 0; i < raw.length; i += 2) rows.push({ phone: raw[i], bells: Math.floor(Number(raw[i + 1]) / 1e6) });
  const players = await Promise.all(rows.map((r) => getPlayer(r.phone)));
  return rows.map((r, i) => ({ ...r, name: players[i]?.name ?? "Player" }));
}

/** Settles finished days (lazily, on the next visit): the top player who hasn't won before. */
export async function settle(upTo = dayBefore(today())) {
  const days = ((await db.cmd<string[]>(["SMEMBERS", K.days]).catch(() => [])) ?? []).filter((d) => d <= upTo).sort();
  for (const day of days) {
    if (await db.cmd<string | null>(["GET", K.winner(day)])) continue;
    const rows = await top(day, 50);
    let w: Winner | null = null;
    for (const r of rows) {
      if (await db.cmd<number>(["SISMEMBER", K.winners, r.phone])) continue;
      w = { day, phone: r.phone, name: r.name, bells: r.bells, at: new Date().toISOString() };
      break;
    }
    await db.cmd(["SET", K.winner(day), JSON.stringify(w ?? { day, none: true }), "EX", String(120 * 86400)]);
    if (w) {
      await db.cmd(["SADD", K.winners, w.phone]);
      if (isMail(w.phone)) {
        const { sendEmail } = await import("@/lib/email");
        await sendEmail(w.phone.slice(5), `You won the SuperYou bell contest!`, `Hi ${w.name},\n\nYou won the SuperYou Christmas bell contest for ${day} with ${w.bells} bells!\n\nOpen the Christmas menu on https://www.superyoulb.com to pick your prize: one ornament from our tree. Reply to this email with your phone number so we can arrange delivery.\n\nMerry Christmas from SuperYou`).catch(() => false);
      } else {
      const { sendText } = await import("@/lib/whatsapp");
      await sendText(w.phone, `🏆 You won the SuperYou bell contest for ${day} with ${w.bells} bells!\n\nOpen the Christmas menu on superyoulb.com to pick your prize: one ornament from our tree. Merry Christmas! 🎄`, "xmas-contest").catch(() => null);
      }
    }
  }
}

export async function getWinner(day: string): Promise<Winner | null> {
  const raw = await db.cmd<string | null>(["GET", K.winner(day)]).catch(() => null);
  const w = raw ? JSON.parse(raw) : null;
  return w && !w.none ? (w as Winner) : null;
}

/** Public view: today's carol, top 10, yesterday's winner, and this player's state. */
export async function board(p: Player | null) {
  await settle().catch(() => null);
  const day = today();
  const carol = carolOfDay(day);
  const [rows, yw, lim] = await Promise.all([top(day, 10), getWinner(dayBefore(day)), limits(carol)]);
  let me: { mail: boolean; name: string; left: number; best: number | null; rank: number | null; won: Winner | null } | null = null;
  if (p) {
    const [left, sc, rk] = await Promise.all([triesLeft(p.phone, day), db.cmd<string | null>(["ZSCORE", K.board(day), p.phone]), db.cmd<number | null>(["ZREVRANK", K.board(day), p.phone])]);
    // A day this player won and hasn't picked the prize for yet (last 10 days).
    let won: Winner | null = null;
    for (let d = dayBefore(day), i = 0; i < 10; i++, d = dayBefore(d)) {
      const w = await getWinner(d);
      if (w && w.phone === p.phone && !w.pick) { won = w; break; }
    }
    me = { mail: isMail(p.phone), name: p.name, left, best: sc ? Math.floor(Number(sc) / 1e6) : null, rank: rk === null ? null : rk + 1, won };
  }
  return {
    on: await contestOn(), day, carol, seconds: Math.round(lim.seconds), tries: TRIES,
    top: rows.map((r) => ({ name: r.name, bells: r.bells, me: !!p && r.phone === p.phone })),
    yesterday: yw ? { name: yw.name, bells: yw.bells } : null,
    me,
  };
}

/** The winner picks one ornament from the tree (a product chosen in Admin). */
export async function pickPrize(p: Player, day: string, href: string, contact?: string) {
  const w = await getWinner(day);
  if (!w || w.phone !== p.phone) return { error: "This prize isn't yours" } as const;
  if (w.pick) return { error: "You've already picked your prize" } as const;
  const x = await xmasPublic();
  const o = x.ornaments.find((y) => y.href === href);
  if (!o) return { error: "Pick one of the ornaments shown" } as const;
  let tel: string | undefined;
  if (isMail(p.phone)) {
    tel = normPhone(contact ?? "") || undefined;
    if (!tel || tel.length < 10) return { error: "Add a phone number so we can arrange delivery" } as const;
  }
  const next: Winner = { ...w, pick: { href: o.href, alt: o.alt, at: new Date().toISOString(), ...(tel ? { contact: tel } : {}) } };
  await db.cmd(["SET", K.winner(day), JSON.stringify(next), "KEEPTTL"]);
  return { pick: next.pick } as const;
}

/** Admin: days played, winners and their picks, the latest first. */
export async function contestAdmin() {
  await settle().catch(() => null);
  const days = ((await db.cmd<string[]>(["SMEMBERS", K.days]).catch(() => [])) ?? []).sort().reverse().slice(0, 40);
  const out = [];
  for (const day of days) {
    const [w, rows] = await Promise.all([getWinner(day), top(day, 10)]);
    out.push({ day, winner: w, top: rows });
  }
  return { on: await contestOn(), today: today(), carol: carolOfDay(), days: out };
}

// ── Morning reminder (opt-in at join; Admin → Christmas switches it on) ──
export const REMINDER_TEMPLATE = "bell_contest_daily";
export const REMINDER_BODY = "Hi {{1}}, your 3 tries in today's SuperYou bell contest are back 🔔 Today's carol is {{2}}. Ring the most golden bells to win a prize from our tree: {{3}}\n\nReply STOP to stop these messages.";
const CAROL_TITLES: Record<string, string> = { "jingle-bells": "Jingle Bells", "deck-the-halls": "Deck the Halls", "we-wish-you": "We Wish You a Merry Christmas", "joy-to-the-world": "Joy to the World", "carol-of-the-bells": "Carol of the Bells" };

/** Daily cron: one WhatsApp per opted-in player while the contest runs and the reminder is switched on. */
export async function sendContestReminders(): Promise<number> {
  const { getXmas } = await import("@/lib/xmas-store");
  const x = await getXmas();
  if (!x.contest?.reminder || !(await contestOn())) return 0;
  const day = today();
  const wa = await import("@/lib/whatsapp");
  const people = (await wa.allContacts()).filter((c) => c.tags.includes("bells") && c.offers !== false && !c.optOutAt);
  let sent = 0;
  for (const c of people) {
    const key = `xc:remind:${day}:${c.phone}`;
    if ((await db.cmd<string | null>(["SET", key, "1", "NX", "EX", String(3 * 86400)])) !== "OK") continue;
    const first = c.name.trim().split(/\s+/)[0] || "there";
    const r = await wa.sendTemplate({ to: c.phone, name: c.name, template: REMINDER_TEMPLATE, language: "en", params: [first, CAROL_TITLES[carolOfDay(day)] ?? carolOfDay(day), "https://www.superyoulb.com/?contest=1"], kind: "xmas-contest" });
    if (r.status === "failed") await db.cmd(["DEL", key]).catch(() => null);
    else sent++;
  }
  return sent;
}
