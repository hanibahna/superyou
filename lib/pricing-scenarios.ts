import "server-only";

// Pricing scenarios: named, saved copies of every pricing setting (discounts and codes, Black Friday,
// minimum margins, SuperPrice, SuperPrime, Subscribe & save, bulk buy, routine sets, Club money rewards,
// welcome offers, delivery fees, import pricing). One scenario is live at a time. Switching first saves
// the live settings into the scenario that was live (so edits made on the normal admin pages are kept),
// then writes the chosen scenario into the shop. Supplier costs (NeoVitale rates) are never part of a
// scenario: they are facts, not choices.

import { db } from "@/lib/db";
import { getGrowth, saveGrowth } from "@/lib/growth-store";
import { getMargins, saveMargins } from "@/lib/margins";
import { getPromotions, getSettings, getSourcing, savePromotions, saveSettings, saveSourcing } from "@/lib/site-store";
import type { Growth } from "@/lib/growth";
import type { Promotions } from "@/lib/site";
import type { LandedPricing } from "@/lib/sourcing";

const KEY = "pricing-scenarios";

export type Pack = {
  promotions: Promotions;
  margins: { floorPct: number; brandFloors: Record<string, number>; subPct: Record<string, number> };
  growth: {
    priceMatch: Omit<Growth["priceMatch"], "sites">;
    prime: Growth["prime"];
    subscribe: Growth["subscribe"];
    bulk: Omit<Growth["bulk"], "wholesale">;
    bundles: Growth["bundles"];
    club: Pick<Growth["club"], "pointsPerDollar" | "rewardPoints" | "rewardValue" | "birthdayPercent" | "memberPrice" | "referral" | "tiers" | "bonus">;
    popup: Pick<Growth["popup"], "percent" | "cartExitPercent" | "wheel" | "minSubtotal">;
    apps: { firstPct: number; doublePoints: boolean };
    samples: { minSubtotal: number };
    waPrice?: Growth["waPrice"];
  };
  delivery: { fee: number; freeThreshold: number };
  checkout: { minOrder: number };
  imports: Record<string, LandedPricing>; // by catalog name
};

export type Scenario = { id: string; name: string; note: string; updatedAt: string; pack: Pack };
export type Snapshot = { at: string; by: string; from: string | null; to: string; pack: Pack };
export type Scenarios = { active: string | null; items: Scenario[]; history: Snapshot[] };

const empty: Scenarios = { active: null, items: [], history: [] };
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export async function getScenarios(): Promise<Scenarios> {
  const raw = await db.cmd<string | null>(["GET", KEY]).catch(() => null);
  return raw ? { ...empty, ...(JSON.parse(raw) as Scenarios) } : clone(empty);
}
async function saveScenarios(v: Scenarios) {
  await db.cmd(["SET", KEY, JSON.stringify({ ...v, history: v.history.slice(0, 15) })]);
}

/** The pricing settings the shop is using right now. */
export async function livePack(): Promise<Pack> {
  const [promotions, m, g, s, src] = await Promise.all([getPromotions(), getMargins(), getGrowth(), getSettings(), getSourcing()]);
  const { sites: _sites, ...priceMatch } = g.priceMatch;
  const { wholesale: _w, ...bulk } = g.bulk;
  const imports: Record<string, LandedPricing> = {};
  for (const r of src.sources) if (r.pricing) imports[r.source] = r.pricing;
  return clone({
    promotions,
    margins: { floorPct: m.floorPct, brandFloors: m.brandFloors, subPct: m.subPct ?? {} },
    growth: {
      priceMatch, prime: g.prime, subscribe: g.subscribe, bulk, bundles: g.bundles,
      club: { pointsPerDollar: g.club.pointsPerDollar, rewardPoints: g.club.rewardPoints, rewardValue: g.club.rewardValue, birthdayPercent: g.club.birthdayPercent, memberPrice: g.club.memberPrice, referral: g.club.referral, tiers: g.club.tiers, bonus: g.club.bonus },
      popup: { percent: g.popup.percent, cartExitPercent: g.popup.cartExitPercent, wheel: g.popup.wheel, minSubtotal: g.popup.minSubtotal },
      apps: { firstPct: g.apps.firstPct, doublePoints: g.apps.doublePoints },
      samples: { minSubtotal: g.samples.minSubtotal },
      waPrice: g.waPrice,
    },
    delivery: { fee: s.delivery.fee, freeThreshold: s.delivery.freeThreshold },
    checkout: { minOrder: s.checkout.minOrder },
    imports,
  });
}

/** Write a scenario's settings into the shop. Everything else in those settings stays as it is. */
async function applyPack(p: Pack) {
  const [m, g, s, src] = await Promise.all([getMargins(), getGrowth(), getSettings(), getSourcing()]);
  const { sites: _s, ...pmBefore } = g.priceMatch;
  const pmChanged = JSON.stringify(pmBefore) !== JSON.stringify(p.growth.priceMatch);
  await savePromotions(clone(p.promotions));
  await saveMargins({ ...m, floorPct: p.margins.floorPct, brandFloors: p.margins.brandFloors, subPct: p.margins.subPct });
  await saveGrowth({
    ...g,
    priceMatch: { ...g.priceMatch, ...p.growth.priceMatch, sites: g.priceMatch.sites },
    prime: p.growth.prime,
    subscribe: p.growth.subscribe,
    bulk: { ...p.growth.bulk, wholesale: g.bulk.wholesale },
    bundles: p.growth.bundles,
    club: { ...g.club, ...p.growth.club },
    popup: { ...g.popup, ...p.growth.popup },
    apps: { ...g.apps, ...p.growth.apps },
    samples: { ...g.samples, ...p.growth.samples },
    // The WhatsApp price offer belongs to the scenario that has it: any other scenario switches it off.
    waPrice: p.growth.waPrice ? { ...p.growth.waPrice } : g.waPrice ? { ...g.waPrice, enabled: false } : undefined,
  });
  await saveSettings({ ...s, delivery: { ...s.delivery, ...p.delivery }, checkout: { ...s.checkout, ...p.checkout } });
  await saveSourcing({ ...src, sources: src.sources.map((r) => (p.imports[r.source] ? { ...r, pricing: p.imports[r.source] } : r)) });
  // SuperPrice prices are worked out from the last price check: redo that step with the new settings now.
  if (pmChanged) await (await import("@/lib/price-match")).reapply().catch((e) => console.error("[scenario superprice]", e));
  // Feeds read prices on request; drop any cached copy so Meta, WhatsApp and Instagram get the new prices on their next fetch.
  try {
    const { revalidatePath } = await import("next/cache");
    revalidatePath("/api/feeds/meta");
    revalidatePath("/", "layout");
  } catch { /* outside a request */ }
  await db.cmd(["INCR", "pricing:ver"]).catch(() => {});
}

const newId = () => Math.random().toString(36).slice(2, 9);

/** First use: the settings live now become the scenario "Regular". */
export async function ensureStarted(by: string): Promise<Scenarios> {
  const s = await getScenarios();
  if (s.items.length) return s;
  const id = newId();
  s.items.push({ id, name: "Regular", note: "The settings that were live when scenarios were set up.", updatedAt: new Date().toISOString(), pack: await livePack() });
  s.active = id;
  s.history.unshift({ at: new Date().toISOString(), by, from: null, to: id, pack: s.items[0].pack });
  await saveScenarios(s);
  return s;
}

export async function createScenario(name: string, from: string | "live", by: string) {
  const s = await ensureStarted(by);
  const src = from === "live" ? await livePack() : s.items.find((x) => x.id === from)?.pack;
  if (!src) throw new Error("Scenario not found");
  const it: Scenario = { id: newId(), name: name.trim().slice(0, 60) || "New scenario", note: "", updatedAt: new Date().toISOString(), pack: clone(src) };
  s.items.push(it);
  await saveScenarios(s);
  return it;
}

export async function updateScenario(id: string, patch: { name?: string; note?: string; pack?: Pack }) {
  const s = await getScenarios();
  const it = s.items.find((x) => x.id === id);
  if (!it) throw new Error("Scenario not found");
  if (patch.name !== undefined) it.name = patch.name.trim().slice(0, 60) || it.name;
  if (patch.note !== undefined) it.note = patch.note.slice(0, 300);
  if (patch.pack) {
    it.pack = clone(patch.pack);
    if (s.active === id) await applyPack(it.pack); // editing the live scenario changes the shop now
  }
  it.updatedAt = new Date().toISOString();
  await saveScenarios(s);
  return it;
}

export async function deleteScenario(id: string) {
  const s = await getScenarios();
  if (s.active === id) throw new Error("Switch to another scenario before deleting the live one");
  s.items = s.items.filter((x) => x.id !== id);
  await saveScenarios(s);
}

/** Save what is live into the live scenario (edits made on the normal admin pages). */
export async function captureLive() {
  const s = await getScenarios();
  const it = s.items.find((x) => x.id === s.active);
  if (!it) return null;
  it.pack = await livePack();
  it.updatedAt = new Date().toISOString();
  await saveScenarios(s);
  return it;
}

/** Make a scenario live. The settings live before are saved into the scenario that was live, and kept in history for undo. */
export async function switchTo(id: string, by: string) {
  const s = await ensureStarted(by);
  const target = s.items.find((x) => x.id === id);
  if (!target) throw new Error("Scenario not found");
  const before = await livePack();
  const prev = s.items.find((x) => x.id === s.active);
  if (prev) (prev.pack = clone(before)), (prev.updatedAt = new Date().toISOString());
  s.history.unshift({ at: new Date().toISOString(), by, from: s.active, to: id, pack: before });
  await applyPack(target.pack);
  s.active = id;
  await saveScenarios(s);
  return target;
}

/** Put back the settings that were live just before a switch (from history). */
export async function undoSwitch(index: number, by: string) {
  const s = await getScenarios();
  const h = s.history[index];
  if (!h) throw new Error("Nothing to undo");
  const now = await livePack();
  await applyPack(h.pack);
  if (h.from) {
    const it = s.items.find((x) => x.id === h.from);
    if (it) it.pack = clone(h.pack);
    s.active = h.from;
  }
  s.history.unshift({ at: new Date().toISOString(), by, from: h.to, to: h.from ?? h.to, pack: now });
  await saveScenarios(s);
}

/** A short, readable summary of a scenario for the admin list. */
export function summary(p: Pack) {
  const live = p.promotions.paused ? [] : p.promotions.discounts.filter((d) => d.enabled);
  const store = live.find((d) => !d.code && d.minSubtotal === 0 && d.scope.kind === "all" && !d.id.startsWith("bf"));
  const bf = live.filter((d) => d.id.startsWith("bf-")).length;
  return {
    allDiscounts: p.promotions.paused ? "Off (master switch)" : "On",
    storeWide: store ? `${store.value}${store.type === "percent" ? "%" : "$"} off${store.exclude?.values?.length ? ` (${store.exclude.values.length} brands excluded)` : ""}` : "None",
    blackFriday: bf ? `On (${bf} brand rules)` : "Off",
    codes: live.filter((d) => d.code).length,
    minMargin: `${p.margins.floorPct}%`,
    superPrice: p.growth.priceMatch.enabled ? `On, ${p.growth.priceMatch.beatPct}% below` : "Off",
    superPrime: p.growth.prime.enabled ? `$${p.growth.prime.monthlyPrice}/month${p.growth.prime.yearlyPrice ? `, $${p.growth.prime.yearlyPrice}/year` : ""}, free delivery from $${p.growth.prime.freeMin}` : "Off",
    subscribe: p.growth.subscribe.enabled ? `${p.growth.subscribe.quarterly || p.growth.subscribe.monthly}%` : "Off",
    bulk: p.growth.bulk.enabled ? (p.growth.bulk.pct ? `${p.growth.bulk.pct}%` : "Same as Subscribe & save") : "Off",
    delivery: `$${p.delivery.fee}, free over $${p.delivery.freeThreshold}`,
    welcome: `${p.growth.popup.percent}% sign-up · ${p.growth.apps.firstPct}% first app order`,
  };
}

/** Lines that differ between two packs, in plain words, for the "what will change" preview. */
export function diff(a: Pack, b: Pack, max = 40): string[] {
  const flat = (v: unknown, path: string, out: Map<string, string>) => {
    if (Array.isArray(v) && v.every((x) => x && typeof x === "object" && "id" in (x as object))) {
      for (const x of v as { id: string; name?: string }[]) flat(x, `${path} › ${x.name || x.id}`, out);
      return;
    }
    if (v && typeof v === "object" && !Array.isArray(v)) { for (const [k, x] of Object.entries(v)) flat(x, path ? `${path} › ${k}` : k, out); return; }
    out.set(path, JSON.stringify(v));
  };
  const A = new Map<string, string>(), B = new Map<string, string>();
  flat(a, "", A); flat(b, "", B);
  const lines: string[] = [];
  for (const k of new Set([...A.keys(), ...B.keys()])) {
    if (A.get(k) === B.get(k)) continue;
    const show = (x?: string) => (x === undefined ? "(none)" : x.length > 60 ? `${x.slice(0, 57)}…` : x);
    lines.push(`${k}: ${show(A.get(k))} → ${show(B.get(k))}`);
    if (lines.length >= max) break;
  }
  return lines;
}
