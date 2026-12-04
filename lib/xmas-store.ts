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
  const off: XmasPublic = { on: false, snow: null, decor: false, colours: false, strip: null, hunt: null, wheel: false, cartBurst: false, sound: false, music: "off", countdown: false, dance: null, card: null, advent: false, daysToXmas };
  if (!isLive(x, now)) return off;
  let advent = false;
  if (m === 12 && d <= 24) {
    const g = await (await import("@/lib/growth-store")).getGrowth().catch(() => null);
    advent = !!g?.advent.enabled;
  }
  return {
    on: true,
    snow: x.snow.enabled ? x.snow : null,
    decor: x.decor,
    colours: x.colours,
    strip: x.strip.enabled ? x.strip.text || "Merry Christmas from SuperYou" : null,
    hunt: x.hunt.enabled ? { percent: x.hunt.percent, minSubtotal: x.hunt.minSubtotal, validDays: x.hunt.validDays } : null,
    wheel: x.wheel,
    cartBurst: x.cartBurst,
    sound: x.sound,
    music: x.music,
    countdown: x.countdown && daysToXmas >= 0,
    dance: x.dance.enabled ? { popup: x.dance.popup } : null,
    card: x.card.enabled && x.card.code ? { code: x.card.code.toUpperCase(), percent: x.card.percent, minSubtotal: x.card.minSubtotal, endsAt: x.endsAt } : null,
    advent,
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
  const voucher = await gs.createVoucher({ prefix: "XMAS", kind: "xmas", percent: x.hunt.percent, amount: 0, minSubtotal: x.hunt.minSubtotal, expires: new Date(ends).toISOString(), owner: phone });
  await db.pipeline([
    ["SET", `vc:owner:xmas:${year}:${phone}`, voucher.code, "EX", DAYS60],
    ["SET", `vc:owner:xmas:${year}:v:${vid}`, voucher.code, "EX", DAYS60],
    ["HINCRBY", `xh:stats:${year}`, "claims", 1],
  ]);
  return { voucher } as const;
}

export async function huntStats() {
  const raw = await db.cmd<string[] | Record<string, string> | null>(["HGETALL", `xh:stats:${YEAR()}`]).catch(() => null);
  const h: Record<string, number> = {};
  if (Array.isArray(raw)) for (let i = 0; i < raw.length; i += 2) h[raw[i]] = Number(raw[i + 1]);
  else if (raw) for (const [k, v] of Object.entries(raw)) h[k] = Number(v);
  return { claims: h.claims ?? 0, finds: Object.fromEntries(HUNT_SPOTS.map((s) => [s.id, h[`find:${s.id}`] ?? 0])) as Record<SpotId, number> };
}
