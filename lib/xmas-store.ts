import "server-only";

import { db } from "@/lib/db";
import { readDoc, writeDoc } from "@/lib/site-store";
import { HUNT_SPOTS, beirutDay, isLive, withXmasDefaults, type SpotId, type Xmas, type XmasPublic } from "@/lib/xmas";

export const getXmas = () => readDoc<Xmas>("xmas", withXmasDefaults(null), (v) => withXmasDefaults(v));
export const saveXmas = (v: Xmas) => writeDoc("xmas", withXmasDefaults(v));

const YEAR = () => Number(beirutDay().slice(0, 4)) - (beirutDay().slice(5, 7) === "01" ? 1 : 0); // Jan belongs to last Christmas

export async function xmasPublic(now = Date.now()): Promise<XmasPublic> {
  const x = await getXmas();
  const day = beirutDay(now);
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)), d = Number(day.slice(8, 10));
  const xmasDay = Date.UTC(m === 1 ? y - 1 : y, 11, 25);
  const daysToXmas = Math.round((xmasDay - Date.UTC(y, m - 1, d)) / 864e5);
  const off: XmasPublic = { on: false, snow: null, decor: false, buttons: "plain", colours: false, strip: null, hunt: null, wheel: false, cartBurst: false, sound: false, music: "off", countdown: false, dance: null, contest: false, newYear: false, ornaments: [], card: null, advent: false, adventHero: null, daysToXmas };
  if (!isLive(x, now)) return off;
  let advent = false;
  if (m === 12 && d <= 24) {
    const g = await (await import("@/lib/growth-store")).getGrowth().catch(() => null);
    advent = !!g?.advent.enabled;
  }
  // the tree's ornaments chosen in Admin, as small pictures that link to their products
  let ornaments: XmasPublic["ornaments"] = [];
  if (x.dance.enabled && x.ornaments?.length) {
    try {
      const { liveProducts } = await import("@/lib/pricing");
      const { shopImg } = await import("@/lib/img-server");
      const all = (await liveProducts()).list;
      for (const raw of x.ornaments) {
        const slug = (/\/products\/([^/?#]+)/.exec(raw)?.[1] ?? raw).trim().toLowerCase();
        const p = all.find((q) => q.slug === slug);
        const src = shopImg(p?.image);
        if (p && src && !ornaments.some((o) => o.href === `/products/${p.slug}/`)) ornaments.push({ href: `/products/${p.slug}/`, src, alt: p.name });
      }
    } catch { ornaments = []; }
  }
  return {
    on: true,
    snow: x.snow.enabled ? x.snow : null,
    decor: x.decor,
    buttons: x.buttons ?? "cranberry",
    colours: x.colours,
    strip: x.strip.enabled ? x.strip.text || "Merry Christmas from SuperYou" : null,
    hunt: x.hunt.enabled ? { reward: x.hunt.reward ?? "samples", percent: x.hunt.percent, minSubtotal: x.hunt.minSubtotal, validDays: x.hunt.validDays } : null,
    wheel: x.wheel,
    cartBurst: x.cartBurst,
    sound: x.sound,
    music: x.music,
    countdown: x.countdown && daysToXmas >= 0,
    dance: x.dance.enabled ? { popup: x.dance.popup } : null,
    contest: x.dance.enabled && (x.contest?.enabled ?? true) && m === 12 && d <= 24,
    newYear: (m === 12 && d >= 25) || m === 1,
    ornaments,
    card: x.card.enabled && x.card.code ? { code: x.card.code.toUpperCase(), reward: x.card.reward ?? "samples", percent: x.card.percent, minSubtotal: x.card.minSubtotal, endsAt: x.endsAt } : null,
    advent,
    adventHero: advent && (x.heroAdvent ?? true) ? { day: d, title: x.adventTitle?.trim() || "Unwrap the super in you, one door a day", layout: x.adventLayout ?? "tree" } : null,
    daysToXmas,
  };
}

// ── Gift hunt ──
const huntKey = (vid: string) => `xh:${YEAR()}:${vid}`;
const DAYS60 = String(60 * 864e2);

export async function huntFound(vid: string): Promise<SpotId[]> {
  if (!vid) return [];
  const got = await db.cmd<string[]>(["SMEMBERS", huntKey(vid)]).catch(() => [] as string[]);
  return HUNT_SPOTS.map((s) => s.id).filter((id) => got.includes(id));
}

export async function huntFind(vid: string, spot: SpotId) {
  const added = await db.cmd<number>(["SADD", huntKey(vid), spot]);
  await db.cmd(["EXPIRE", huntKey(vid), DAYS60]);
  if (added) await db.cmd(["HINCRBY", `xh:stats:${YEAR()}`, `find:${spot}`, 1]).catch(() => null);
  return huntFound(vid);
}

/** All gifts found → one Christmas code per browser and per WhatsApp number (the same code again if asked twice). */
export async function huntClaim(vid: string, phone: string) {
  const x = await getXmas();
  if (!isLive(x) || !x.hunt.enabled) return { error: "The gift hunt has ended" } as const;
  const found = await huntFound(vid);
  if (found.length < HUNT_SPOTS.length) return { error: `Find all ${HUNT_SPOTS.length} gifts first (${found.length} so far)` } as const;
  const gs = await import("@/lib/growth-store");
  const year = YEAR();
  for (const key of [`vc:owner:xmas:${year}:${phone}`, `vc:owner:xmas:${year}:v:${vid}`]) {
    const code = await db.cmd<string | null>(["GET", key]);
    if (code) {
      const v = await gs.getVoucher(code);
      if (v && !v.used) return { voucher: v } as const;
      if (v?.used) return { error: "This Christmas gift has already been used. Merry Christmas!" } as const;
    }
  }
  const ends = Math.min(Date.now() + x.hunt.validDays * 864e5, x.endsAt ? Date.parse(`${x.endsAt}T21:59:59Z`) : Infinity);
  // Free samples: nothing off the price (percent 0, amount 0); checkout adds one sample per product bought.
  const samples = (x.hunt.reward ?? "samples") === "samples";
  const voucher = await gs.createVoucher({ prefix: "XMAS", kind: "xmas", percent: samples ? 0 : x.hunt.percent, amount: 0, minSubtotal: samples ? 0 : x.hunt.minSubtotal, expires: new Date(ends).toISOString(), owner: phone, ...(samples ? { note: "samples" } : {}) });
  await db.pipeline([
    ["SET", `vc:owner:xmas:${year}:${phone}`, voucher.code, "EX", DAYS60],
    ["SET", `vc:owner:xmas:${year}:v:${vid}`, voucher.code, "EX", DAYS60],
    ["HINCRBY", `xh:stats:${year}`, "claims", 1],
  ]);
  return { voucher } as const;
}

/** The code goes only to WhatsApp (having it proves the number): pushed now, or sent back when the shopper
 *  messages us "XM-XXXXXX" from the tap-to-WhatsApp button. Asking again re-sends the same code. */
export async function huntSend(vid: string, phone: string) {
  const r = await huntClaim(vid, phone);
  if ("error" in r) return r;
  const v = r.voucher;
  const { randomBytes } = await import("node:crypto");
  const rid = randomBytes(4).toString("hex").toUpperCase().slice(0, 6);
  await db.cmd(["SET", `xh:rid:${rid}`, v.code, "EX", DAYS60]);
  const wap = await import("@/lib/waprice");
  // The approved "personal_offer" template reaches any number (no 24 h window); a dedicated code template needs a
  // verified Meta business. Fall back to the code template / plain message if it fails.
  const until = new Date(v.expires).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  const wa = await import("@/lib/whatsapp");
  // personal_offer says "… for {{3}} off": only fits a % reward. Samples codes go as the plain message / tap flow.
  const t = v.percent > 0 ? await wa.sendTemplate({ to: v.owner, template: "personal_offer", language: "en", params: ["there", v.code, `up to ${v.percent}% extra`, until], kind: "xmas" }).catch(() => null) : null;
  const via = t?.status === "sent" ? "template" : await wap.pushCode(v.owner, v.code, huntText(v), "xmas", "", `Christmas gift code ${v.code}`).catch(() => null);
  if (via) await db.cmd(["HINCRBY", `xh:stats:${YEAR()}`, "sent", 1]).catch(() => null);
  // Only the code template is sure to arrive; a plain message reaches only people who wrote to us in the last 24 h,
  // so then the card shows the tap-to-WhatsApp button (they message us, we reply with the code).
  return { sent: via === "template", rid, phoneEnd: v.owner.slice(-3), waNumber: wap.waNumber() } as const;
}

function huntText(v: { code: string; percent: number; minSubtotal: number; expires: string }) {
  const until = new Date(v.expires).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  const what = v.percent > 0 ? `Up to ${v.percent}% extra off, on top of our sale prices${v.minSubtotal ? ` orders over $${v.minSubtotal}` : ""}.` : "A free sample with every product you buy: buy 3 products, get 3 samples.";
  return `🎁 Your SuperYou Christmas gift code: *${v.code}*\n\n${what} One order, until ${until}, with this WhatsApp number only.\n\nType it in your bag on superyoulb.com. Terms: superyoulb.com/christmas/terms\n\nMerry Christmas! 🎄`;
}

/** Webhook: "XM-XXXXXX" from the hunt's tap-to-WhatsApp button → we reply with the code. The code follows the
 *  WhatsApp that asked (unless that number already has its own Christmas code). */
export async function huntTap(from: string, text: string): Promise<boolean> {
  const m = text.match(/\bXM-([A-Z0-9]{6})\b/i);
  if (!m) return false;
  const code = await db.cmd<string | null>(["GET", `xh:rid:${m[1].toUpperCase()}`]).catch(() => null);
  const gs = await import("@/lib/growth-store");
  const v = code ? await gs.getVoucher(code) : null;
  if (!v || v.used) return false;
  const { normPhone } = await import("@/lib/wa");
  const sender = normPhone(from) || from;
  const year = YEAR();
  if (sender !== v.owner) {
    const own = await db.cmd<string | null>(["GET", `vc:owner:xmas:${year}:${sender}`]).catch(() => null);
    if (own && own !== v.code) return false; // that WhatsApp already has a Christmas code of its own
    await db.cmd(["DEL", `vc:owner:xmas:${year}:${v.owner}`]).catch(() => null);
    v.owner = sender;
    await db.pipeline([["SET", `vc:${v.code}`, JSON.stringify(v)], ["SET", `vc:owner:xmas:${year}:${sender}`, v.code, "EX", DAYS60]]);
  }
  const { sendText } = await import("@/lib/whatsapp");
  const r = await sendText(v.owner, huntText(v), "xmas");
  if (!r.error) await db.cmd(["HINCRBY", `xh:stats:${year}`, "sent", 1]).catch(() => null);
  return true;
}

/** The shopper typed the code from WhatsApp on the hunt card: it must be the code unwrapped in this browser. */
export async function huntCheck(vid: string, raw: string) {
  const code = raw.trim().toUpperCase();
  const mine = await db.cmd<string | null>(["GET", `vc:owner:xmas:${YEAR()}:v:${vid}`]).catch(() => null);
  if (!mine || mine !== code) return { error: "That isn't the code we sent you. Check WhatsApp and try again." } as const;
  const v = await (await import("@/lib/growth-store")).getVoucher(code);
  if (!v) return { error: "That code isn't valid" } as const;
  if (v.used) return { error: "This Christmas gift has already been used. Merry Christmas!" } as const;
  return { voucher: v } as const;
}

export async function huntStats() {
  const raw = await db.cmd<string[] | Record<string, string> | null>(["HGETALL", `xh:stats:${YEAR()}`]).catch(() => null);
  const h: Record<string, number> = {};
  if (Array.isArray(raw)) for (let i = 0; i < raw.length; i += 2) h[raw[i]] = Number(raw[i + 1]);
  else if (raw) for (const [k, v] of Object.entries(raw)) h[k] = Number(v);
  return { claims: h.claims ?? 0, finds: Object.fromEntries(HUNT_SPOTS.map((s) => [s.id, h[`find:${s.id}`] ?? 0])) as Record<SpotId, number> };
}

// ── Advent calendar on WhatsApp: shoppers send "ADVENT" to join, then get the new door each morning ──

const ADVENT_JOIN = /^\s*advent\b/i;
const adventDayNow = (year: number) => {
  const d = beirutDay(); // YYYY-MM-DD in Beirut
  return d.startsWith(`${year}-12-`) ? Number(d.slice(8, 10)) : 0;
};
const adventLink = (day: number, medium: string) =>
  `${(process.env.NEXT_PUBLIC_SITE_URL || "https://www.superyoulb.com").replace(/\/$/, "")}/advent/?door=${day}&utm_source=whatsapp&utm_medium=${medium}&utm_campaign=advent`;

/** "ADVENT" from the advent page's WhatsApp button: tag the contact and reply with today's door. */
export async function adventJoin(from: string, text: string, name?: string): Promise<boolean> {
  if (!ADVENT_JOIN.test(text)) return false;
  const { getGrowth } = await import("@/lib/growth-store");
  const g = await getGrowth();
  if (!g.advent.enabled) return false;
  const wa = await import("@/lib/whatsapp");
  const res = await wa.upsertContact({ phone: from, name, source: "advent", tags: ["advent"] });
  if (!res) return false;
  const day = adventDayNow(g.advent.year);
  const open = day >= 1 && day <= 24;
  const msg = [
    open ? "You're in! 🎄 Every morning until 24 December we'll send you the new door of the SuperYou Advent Calendar." : "You're in! 🎄 We'll send you each new door of the SuperYou Advent Calendar, every morning from 1 to 24 December.",
    open ? `Door ${day} is open now: ${adventLink(day, "join")}` : "",
    res.contact.offers ? "" : "Want our offers and new arrivals on WhatsApp too? Reply OFFERS.",
    "Reply STOP anytime to stop.",
  ].filter(Boolean).join("\n\n");
  await wa.sendText(from, msg, "advent");
  return true;
}

/** Daily (cron): "door N is open" to everyone who joined, once per door. Uses the advent_daily_door template. */
export async function sendAdventReminders(): Promise<number> {
  const { getGrowth } = await import("@/lib/growth-store");
  const g = await getGrowth();
  if (!g.advent.enabled) return 0;
  const day = adventDayNow(g.advent.year);
  if (day < 1 || day > 24) return 0;
  const wa = await import("@/lib/whatsapp");
  const people = (await wa.allContacts()).filter((c) => c.tags.includes("advent"));
  let sent = 0;
  for (const c of people) {
    const key = `wa:advent:${g.advent.year}:${day}:${c.phone}`;
    if ((await db.cmd<string | null>(["SET", key, "1", "NX", "EX", 3 * 86400])) !== "OK") continue;
    const first = c.name.trim().split(/\s+/)[0] || "there";
    const r = await wa.sendTemplate({ to: c.phone, name: c.name, template: "advent_daily_door", language: "en", params: [first, String(day), adventLink(day, "reminder")], kind: "advent" });
    if (r.status === "failed") await db.cmd(["DEL", key]).catch(() => null);
    else sent++;
  }
  return sent;
}

/** How many people get the daily door (for the admin). */
export async function adventMembers(): Promise<number> {
  const wa = await import("@/lib/whatsapp");
  return (await wa.allContacts()).filter((c) => c.tags.includes("advent")).length;
}
