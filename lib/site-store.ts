import "server-only";

// Admin-editable documents (settings, homepage, promotions, search, videos, routine, layout),
// each stored as one JSON value. Cached per server instance for a few seconds.

import { ensureSeeded } from "@/lib/catalog";
import { db } from "@/lib/db";
import {
  defaultCollections, type Collections,
  defaultLanding, defaultPromotions, defaultSearchSettings, defaultVideoLibrary, syncFreeOver, withDefaults,
  type Landing, type Promotions, type SearchSettings, type Settings, type VideoLibrary,
} from "@/lib/site";
import { defaultLayout, type LayoutOptions } from "@/lib/layouts";
import { withSourcingDefaults, type Sourcing } from "@/lib/sourcing";
import { MASK, SECRET_KEYS, withMarketingDefaults, type Marketing } from "@/lib/marketing";
import { defaultRoutine, type RoutineConfig } from "@/lib/routine";
import { defaultServices, type Booking, type ServicesConfig } from "@/lib/services";

const TTL = 5000;
const g = globalThis as unknown as { __docs?: Map<string, { at: number; value: unknown }> };
const cache = (g.__docs ??= new Map());

async function read<T>(key: string, fallback: T, fix: (v: T) => T = (v) => v): Promise<T> {
  await ensureSeeded();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  let value = fallback;
  try {
    const raw = await db.cmd<string | null>(["GET", key]);
    if (raw) value = fix(JSON.parse(raw) as T);
  } catch {
    // never let a database hiccup break the shop
  }
  cache.set(key, { at: Date.now(), value });
  return value;
}

async function write<T>(key: string, value: T) {
  await db.cmd(["SET", key, JSON.stringify(value)]);
  cache.set(key, { at: Date.now(), value });
}

// One-off (3 Dec 2026, owner's request): the @superyoulb TikTok account is taken off the website —
// social link, homepage TikTok section and TikTok videos are switched off (each can be switched back on
// in Admin). The documents as they were are kept in "backup:tiktok-off-20261203" for undo.
let ttChecked = false;
async function tiktokOff() {
  if (ttChecked) return;
  ttChecked = true;
  const first = await db.cmd<string | null>(["SET", "mig:tiktok-off-20261203", "1", "NX"]).catch(() => null);
  if (first !== "OK") return;
  const [rs, rl, rv] = await Promise.all(["settings", "landing", "videos"].map((k) => db.cmd<string | null>(["GET", k]).catch(() => null)));
  await db.cmd(["SET", "backup:tiktok-off-20261203", JSON.stringify({ settings: rs, landing: rl, videos: rv })]).catch(() => null);
  if (rs) { const v = JSON.parse(rs) as Settings; if (v.social?.tiktok) await write("settings", { ...v, social: { ...v.social, tiktok: "" } }); }
  if (rl) {
    const v = JSON.parse(rl) as Landing;
    await write("landing", { ...v, sections: v.sections.map((x) => (x.type === "social" && (x.source === "tiktok-profile" || /tiktok/i.test(x.title)) ? { ...x, enabled: false } : x)) });
  }
  if (rv) {
    const v = JSON.parse(rv) as VideoLibrary;
    await write("videos", { ...v, items: v.items.map((x) => (x.source?.startsWith("tiktok:") || /tiktok\.com/i.test(x.url) ? { ...x, enabled: false } : x)) });
  }
  cache.clear();
}

export const getSettings = async () => { await tiktokOff(); return read<Settings>("settings", withDefaults(null), (v) => withDefaults(v)).then((x) => syncFreeOver(x)); };
export const saveSettings = (v: Settings) => write("settings", v);

export const getLanding = async () => { await tiktokOff(); return read<Landing>("landing", defaultLanding); };
export const saveLanding = (v: Landing) => write("landing", v);

export const getPromotions = () => read<Promotions>("promotions", defaultPromotions, (v) => ({ ...defaultPromotions, ...v }));
export const savePromotions = (v: Promotions) => write("promotions", v);

export const getSearchSettings = () =>
  read<SearchSettings>("search", defaultSearchSettings, (v) => ({
    ...defaultSearchSettings, ...v,
    fields: { ...defaultSearchSettings.fields, ...v.fields },
    filters: { ...defaultSearchSettings.filters, ...v.filters },
  }));
export const saveSearchSettings = (v: SearchSettings) => write("search", v);

export const getVideoLibrary = async () => { await tiktokOff(); return readVideos(); };
const readVideos = () => read<VideoLibrary>("videos", defaultVideoLibrary, (v) => ({ ...defaultVideoLibrary, ...v, show: { ...defaultVideoLibrary.show, ...v.show } }));
export const saveVideoLibrary = (v: VideoLibrary) => write("videos", v);

export const getRoutine = () => read<RoutineConfig>("routine", defaultRoutine, (v) => ({ ...defaultRoutine, ...v }));
export const saveRoutine = (v: RoutineConfig) => write("routine", v);

export const getCollections = () => read<Collections>("collections", defaultCollections);
export const saveCollections = (v: Collections) => write("collections", v);

export const getLayout = () => read<LayoutOptions>("layout", defaultLayout, (v) => ({ ...defaultLayout, ...v }));
export const saveLayout = (v: LayoutOptions) => write("layout", v);

/** Count one coupon use (best effort, at order time). */
export async function countCouponUse(code: string) {
  const p = await getPromotions();
  const d = p.discounts.find((x) => x.code && x.code.toLowerCase() === code.toLowerCase());
  if (!d) return;
  d.used += 1;
  await savePromotions(p);
}

export const getServices = () => read<ServicesConfig>("services", defaultServices, (v) => ({ ...defaultServices, ...v }));
export const saveServices = (v: ServicesConfig) => write("services", v);

// Bookings and event sign-ups: one JSON value each, indexed by a sorted set.
export async function saveBooking(b: Booking) {
  await db.pipeline([["SET", `booking:${b.id}`, JSON.stringify(b)], ["ZADD", "bookings", Date.parse(`${b.date}T${b.time}:00`) || Date.now(), b.id]]);
}
export async function getBooking(id: string): Promise<Booking | null> {
  const raw = await db.cmd<string | null>(["GET", `booking:${id}`]);
  return raw ? (JSON.parse(raw) as Booking) : null;
}
export async function listBookings(limit = 1000): Promise<Booking[]> {
  const ids = (await db.cmd<string[]>(["ZREVRANGE", "bookings", 0, limit - 1])) ?? [];
  if (!ids.length) return [];
  const rows = await db.pipeline(ids.map((id) => ["GET", `booking:${id}`]));
  return rows.map((r) => (r ? (JSON.parse(String(r)) as Booking) : null)).filter((b): b is Booking => !!b);
}

// Catalog visibility: hide whole sources (imported catalogs) or brands from the shop.
/** hiddenCategories: whole categories switched off (Fragrance is off until switched back on, 28 Nov 2026).
 *  hiddenLines: product lines switched off, written "Brand: words" (e.g. "La Roche-Posay: Effaclar"). */
export type Visibility = { hiddenSources: string[]; hiddenBrands: string[]; hiddenCategories: string[]; hiddenLines: string[] };
const readVisibility = () => read<Visibility>("visibility", { hiddenSources: [], hiddenBrands: ["Sephora"], hiddenCategories: ["fragrance"], hiddenLines: [] }, (v) => ({ hiddenSources: v.hiddenSources ?? [], hiddenBrands: v.hiddenBrands ?? [], hiddenCategories: v.hiddenCategories ?? ["fragrance"], hiddenLines: v.hiddenLines ?? [] }));
let sephoraChecked = false;
/** One-off (28 Nov 2026, owner's request): Sephora is switched off once; it can be switched back on in Admin → Catalog visibility. */
export async function getVisibility(): Promise<Visibility> {
  const v = await readVisibility();
  if (sephoraChecked) return v;
  sephoraChecked = true;
  const first = await db.cmd<string | null>(["SET", "mig:sephora-off-20261128", "1", "NX"]).catch(() => null);
  if (first === "OK" && !v.hiddenBrands.some((b) => b.toLowerCase() === "sephora")) {
    const next = { ...v, hiddenBrands: [...v.hiddenBrands, "Sephora"] };
    await saveVisibility(next);
    return next;
  }
  return v;
}
/** True when a product falls in a hidden product line ("Brand: words", all words in its name). */
export function inHiddenLine(p: { brand: string; name: string }, lines: string[]): boolean {
  const b = p.brand.toLowerCase(), n = ` ${p.name.toLowerCase()} `;
  return lines.some((l) => {
    const [brand, words = ""] = l.split(":").map((x) => x.trim().toLowerCase());
    if (!brand || brand !== b) return false;
    const ws = words.split(/\s+/).filter(Boolean);
    return ws.length > 0 && ws.every((w) => n.includes(` ${w}`));
  });
}
export const saveVisibility = (v: Visibility) => write("visibility", v);

/** Product labels (Admin → Catalog → Product labels). */
// One-off (3 Dec 2026, owner's request): badges off the website. Product labels are switched off with
// their own switch (Admin → Product labels turns them back on); the rules stay as they were.
let badgesChecked = false;
async function badgesOff() {
  if (badgesChecked) return;
  badgesChecked = true;
  if ((await db.cmd<string | null>(["SET", "mig:badges-off-20261203", "1", "NX"]).catch(() => null)) !== "OK") return;
  const raw = await db.cmd<string | null>(["GET", "labels"]).catch(() => null);
  const { defaultLabels } = await import("@/lib/labels");
  const cur = raw ? (JSON.parse(raw) as import("@/lib/labels").Labels) : defaultLabels;
  await db.cmd(["SET", "backup:badges-off-20261203", raw ?? ""]).catch(() => null);
  await write("labels", { enabled: false, rules: cur.rules ?? [] });
  cache.delete("labels");
}
export const getLabels = async () => { await badgesOff(); return read<import("@/lib/labels").Labels>("labels", (await import("@/lib/labels")).defaultLabels, (v) => ({ enabled: v.enabled ?? true, rules: v.rules ?? [] })); };
export const saveLabels = (v: import("@/lib/labels").Labels) => write("labels", v);

/** For other server modules that keep their own admin document (e.g. lib/growth-store.ts). */
export const readDoc = read;
export const writeDoc = write;

/** Ad platforms, tracking tags and campaigns (Admin → Campaigns & ads). Holds secrets: server only. */
export const getMarketing = () => read<Marketing>("marketing", withMarketingDefaults(null), (v) => withMarketingDefaults(v));
export async function saveMarketing(v: Marketing) {
  // The admin page sees secrets masked; a masked value means "keep what's saved".
  const old = await getMarketing();
  const tracking = { ...v.tracking };
  for (const k of SECRET_KEYS) if (tracking[k] === MASK) tracking[k] = old.tracking[k];
  const campaigns = v.campaigns.map((c) => ({ ...c, id: c.id || Math.random().toString(36).slice(2, 10) }));
  await write("marketing", withMarketingDefaults({ tracking, campaigns }));
}

/** Local vs international catalogs: delivery times and import pricing (Admin → Sourcing). */
export const getSourcing = () => read<Sourcing>("sourcing", withSourcingDefaults(null), (v) => withSourcingDefaults(v));
export const saveSourcing = (v: Sourcing) => write("sourcing", withSourcingDefaults(v));
