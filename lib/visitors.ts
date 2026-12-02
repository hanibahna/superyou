import "server-only";

// Website visitors: who is on the shop right now, and daily counts (Admin → Visitors).
// Anonymous: a random id kept on the visitor's device, country/city from Vercel (no IP address is stored),
// the page they're on, where they came from and what's in their bag. A name shows only if they gave it in the chat.

import { db } from "@/lib/db";

const DAY = 86400;
const KEEP_DAYS = 120;
const ONLINE_SEC = 75; // last heartbeat within this = online
const SESSION_GAP = 30 * 60_000; // 30 min quiet = a new visit

export type Visitor = {
  vid: string;
  since: string; // this visit started
  last: string;
  path: string;
  title: string;
  pages: number; // pages this visit
  trail: string[]; // last pages this visit
  country: string;
  city: string;
  device: "phone" | "tablet" | "computer";
  browser: string;
  os: string;
  source: string;
  bag?: { n: number; v: number };
  name?: string;
  chat?: string; // chat id, when they used the website chat
  lang?: string;
  returning: boolean;
  visits: number;
};

export type Ping = { vid: string; path: string; title?: string; ref?: string; utm?: string; bag?: { n: number; v: number }; name?: string; chat?: string; lang?: string; leave?: boolean };

const BOT = /bot|crawl|spider|slurp|preview|lighthouse|headless|facebookexternalhit|whatsapp|telegram|curl|wget|python|axios|node-fetch|vercel|monitor|uptime|pingdom/i;
export const isBot = (ua: string) => !ua || BOT.test(ua);

export const beirutDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut", year: "numeric", month: "2-digit", day: "2-digit" }).format(d).replaceAll("-", "");

function device(ua: string): Visitor["device"] {
  if (/iPad|Tablet|Nexus 7|Nexus 10|SM-T|Kindle|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "phone";
  return "computer";
}
const browser = (ua: string) =>
  /SuperYouApp/.test(ua) ? "SuperYou app" : /Instagram/.test(ua) ? "Instagram" : /FBAN|FBAV/.test(ua) ? "Facebook" : /TikTok|musical_ly/i.test(ua) ? "TikTok" :
  /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Other";
const os = (ua: string) => (/iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Other");

/** Where the visit came from: the campaign tag, else the referring site, else Direct. */
function sourceOf(ref?: string, utm?: string) {
  if (utm) return utm.toLowerCase().slice(0, 40);
  if (!ref) return "Direct";
  let h = "";
  try { h = new URL(ref).hostname.replace(/^www\.|^m\.|^l\.|^lm\./, ""); } catch { return "Direct"; }
  if (/superyoulb\.com$|shopsuperyou\.com$|vercel\.app$/.test(h)) return "Direct";
  if (/google\./.test(h)) return "Google";
  if (/bing\.com/.test(h)) return "Bing";
  if (/instagram\.com/.test(h)) return "Instagram";
  if (/facebook\.com|fb\.com/.test(h)) return "Facebook";
  if (/tiktok\.com/.test(h)) return "TikTok";
  if (/whatsapp\.com|wa\.me/.test(h)) return "WhatsApp";
  if (/chatgpt\.com|openai\.com/.test(h)) return "ChatGPT";
  if (/perplexity\.ai/.test(h)) return "Perplexity";
  if (/claude\.ai/.test(h)) return "Claude";
  if (/snapchat\.com/.test(h)) return "Snapchat";
  if (/youtube\.com|youtu\.be/.test(h)) return "YouTube";
  return h.slice(0, 40);
}

const cleanPath = (p: string) => (p.startsWith("/") ? p.split(/[?#]/)[0].slice(0, 200) : "/");

/** A page view or a heartbeat from the shop. */
export async function ping(p: Ping, h: { ua: string; country?: string | null; city?: string | null }) {
  if (!/^[a-z0-9]{12,40}$/.test(p.vid)) return;
  const now = Date.now();
  const key = `vis:v:${p.vid}`;
  if (p.leave) {
    await db.pipeline([["ZREM", "vis:live", p.vid]]);
    return;
  }
  const raw = await db.cmd<string | null>(["GET", key]);
  const prev = raw ? (JSON.parse(raw) as Visitor) : null;
  const newVisit = !prev || now - Date.parse(prev.last) > SESSION_GAP;
  const path = cleanPath(p.path);
  const pageChanged = newVisit || prev!.path !== path;
  const day = beirutDay();
  const cmds: (string | number)[][] = [];
  let returning = prev?.returning ?? false;
  let visits = prev?.visits ?? 0;
  if (newVisit) {
    // First time this device has ever visited?
    const first = await db.cmd<string | null>(["SET", `vis:seen:${p.vid}`, String(now), "NX", "EX", 400 * DAY]);
    returning = !first;
    visits = (prev?.visits ?? (returning ? 1 : 0)) + 1;
  }
  const v: Visitor = {
    vid: p.vid,
    since: newVisit ? new Date(now).toISOString() : prev!.since,
    last: new Date(now).toISOString(),
    path,
    title: (p.title ?? "").replace(/\s*[|·–-]\s*SuperYou.*$/i, "").slice(0, 100) || prev?.title || "",
    pages: newVisit ? 1 : prev!.pages + (pageChanged ? 1 : 0),
    trail: pageChanged ? [...(newVisit ? [] : prev!.trail), path].slice(-8) : prev!.trail,
    country: (h.country || prev?.country || "").slice(0, 2).toUpperCase(),
    city: h.city ? decodeURIComponent(h.city).slice(0, 40) : prev?.city ?? "",
    device: device(h.ua),
    browser: browser(h.ua),
    os: os(h.ua),
    source: newVisit ? sourceOf(p.ref, p.utm) : prev!.source,
    bag: p.bag && p.bag.n > 0 ? { n: Math.min(999, Math.round(p.bag.n)), v: Math.round(p.bag.v * 100) / 100 } : undefined,
    name: p.name?.trim().slice(0, 60) || prev?.name,
    chat: p.chat && /^[a-z0-9]{20,40}$/.test(p.chat) ? p.chat : prev?.chat,
    lang: p.lang?.slice(0, 5) || prev?.lang,
    returning,
    visits,
  };
  cmds.push(["SET", key, JSON.stringify(v), "EX", 30 * DAY], ["ZADD", "vis:live", now, p.vid], ["ZREMRANGEBYSCORE", "vis:live", 0, now - 15 * 60_000]);
  if (pageChanged) {
    cmds.push(["HINCRBY", `vis:d:${day}`, "pv", 1], ["ZINCRBY", `vis:p:${day}`, 1, path], ["PFADD", `vis:u:${day}`, p.vid]);
    for (const k of [`vis:d:${day}`, `vis:p:${day}`, `vis:u:${day}`]) cmds.push(["EXPIRE", k, KEEP_DAYS * DAY]);
  }
  if (newVisit) {
    cmds.push(["HINCRBY", `vis:d:${day}`, "visits", 1], ["HINCRBY", `vis:d:${day}`, returning ? "returning" : "new", 1]);
    for (const [k, val] of [["s", v.source], ["c", v.country || "??"], ["dev", v.device]] as const) cmds.push(["ZINCRBY", `vis:${k}:${day}`, 1, val], ["EXPIRE", `vis:${k}:${day}`, KEEP_DAYS * DAY]);
  }
  await db.pipeline(cmds);
}

/** Who is on the shop right now (newest activity first). */
export async function online(): Promise<Visitor[]> {
  const ids = (await db.cmd<string[]>(["ZREVRANGEBYSCORE", "vis:live", "+inf", Date.now() - ONLINE_SEC * 1000])) ?? [];
  if (!ids.length) return [];
  const rows = await db.pipeline(ids.slice(0, 300).map((id) => ["GET", `vis:v:${id}`]));
  return rows.map((r) => (r ? (JSON.parse(String(r)) as Visitor) : null)).filter((x): x is Visitor => !!x);
}

const zTop = async (key: string, n = 10) => {
  const flat = (await db.cmd<string[]>(["ZREVRANGE", key, 0, n - 1, "WITHSCORES"])) ?? [];
  const out: [string, number][] = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i], Number(flat[i + 1])]);
  return out;
};

/** Daily counts and the top pages / sources / countries / devices over the last `days` days. */
export async function stats(days: number) {
  const list = Array.from({ length: days }, (_, i) => beirutDay(new Date(Date.now() - i * DAY * 1000))).reverse();
  const daily = await Promise.all(list.map(async (d) => {
    const [h, u] = await db.pipeline([["HGETALL", `vis:d:${d}`], ["PFCOUNT", `vis:u:${d}`]]);
    const flat = (h as string[] | null) ?? [];
    const o: Record<string, number> = {};
    for (let i = 0; i < flat.length; i += 2) o[flat[i]] = Number(flat[i + 1]);
    return { day: d, visitors: Number(u ?? 0), views: o.pv ?? 0, visits: o.visits ?? 0, new: o.new ?? 0, returning: o.returning ?? 0 };
  }));
  // Unique visitors over the whole range (a person who came on 3 days counts once).
  const unique = Number((await db.cmd<number>(["PFCOUNT", ...list.map((d) => `vis:u:${d}`)])) ?? 0);
  // Top lists: merge the per-day sorted sets for the range.
  const top = async (k: string) => {
    if (list.length === 1) return zTop(`vis:${k}:${list[0]}`);
    const dest = `vis:tmp:${k}:${list[0]}:${list.length}`;
    await db.pipeline([["ZUNIONSTORE", dest, list.length, ...list.map((d) => `vis:${k}:${d}`)], ["EXPIRE", dest, 120]]);
    return zTop(dest);
  };
  const [pages, sources, countries, devices] = await Promise.all([top("p"), top("s"), top("c"), top("dev")]);
  return { daily, unique, pages, sources, countries, devices };
}
