import "server-only";

// SuperScan's routine: a wide, varied shortlist per step from the whole visible catalog (every brand,
// every price level, products classified by the step map rather than by name alone), then Claude picks
// per step from the scan's findings, each product's ingredients and, after the customer's follow-up,
// what they use now and what they want. If AI fails, the rules' order stands.

import { after } from "next/server";
import { toCards } from "@/lib/listing";
import { liveProducts } from "@/lib/pricing";
import { buildRoutine, type RoutineAnswers, type RoutineConfig } from "@/lib/routine";
import { getStepMap } from "@/lib/scan-map";
import type { ScanSeen } from "@/lib/routine-ai";

export type ScanExtra = { using?: string; hopes?: string; budget?: RoutineAnswers["budget"]; profile?: string[]; noRetinoids?: boolean };

const SCORE_KEYS = ["hydration", "oilBalance", "clarity", "evenTone", "calm", "smoothness", "firmness"] as const;
/** The graded part of the AI reading, checked and trimmed (scores 0–100, known severities only). */
export function cleanReading(a: { findings?: { issue: string; severity: string; zone?: string }[]; scores?: Record<string, number>; barrier?: string; priorities?: string[] }) {
  const sev = ["mild", "moderate", "marked"] as const;
  const scores = Object.fromEntries(SCORE_KEYS.flatMap((k) => { const v = Number(a.scores?.[k]); return Number.isFinite(v) ? [[k, Math.max(0, Math.min(100, Math.round(v)))]] : []; })) as Partial<Record<(typeof SCORE_KEYS)[number], number>>;
  return {
    findings: (a.findings ?? []).filter((x) => x?.issue && sev.includes(x.severity as never)).slice(0, 6).map((x) => ({ issue: String(x.issue).slice(0, 80), severity: x.severity as (typeof sev)[number], zone: x.zone ? String(x.zone).slice(0, 30) : undefined })),
    scores,
    barrier: a.barrier === "stressed" ? ("stressed" as const) : a.barrier === "healthy" ? ("healthy" as const) : undefined,
    priorities: (a.priorities ?? []).map(String).filter(Boolean).slice(0, 3).map((x) => x.slice(0, 120)),
  };
}
// Not for pregnancy / breastfeeding: retinoids and hydroquinone are taken off the shortlist before the AI sees it.
const NOT_IN_PREGNANCY = /retin(ol|al|oid|yl|oate|aldehyde)|adapalene|tretinoin|hydroquinone|hydroxypinacolone|granactive/i;
type Card = ReturnType<typeof toCards>[number];

const PER_STEP = 16; // candidates per step given to the AI
const PER_BRAND = 2;

/** Variety: the best-scored first, at most 2 per brand, and always some premium and some budget options. */
function diversify(ranked: Card[], prefer: Set<string>): Card[] {
  const out: Card[] = [];
  const brands = new Map<string, number>();
  const take = (p: Card) => {
    if (out.includes(p) || out.length >= PER_STEP) return;
    const b = p.brand.toLowerCase();
    if ((brands.get(b) ?? 0) >= PER_BRAND) return;
    brands.set(b, (brands.get(b) ?? 0) + 1);
    out.push(p);
  };
  // Brands the customer named first (up to 2 of each), then premium (≥ $50) and budget (≤ $20) picks, then the rest.
  ranked.filter((p) => prefer.has(p.brand.toLowerCase())).slice(0, 4).forEach(take);
  ranked.filter((p) => p.price >= 50).slice(0, 8).forEach((p) => out.filter((x) => x.price >= 50).length < 4 && take(p));
  ranked.filter((p) => p.price <= 20).slice(0, 8).forEach((p) => out.filter((x) => x.price <= 20).length < 3 && take(p));
  ranked.forEach(take);
  // Back in score order so the rules' first choice stays first.
  return ranked.filter((p) => out.includes(p));
}

/** Products the customer says they use, found in our catalog (brand named + best name overlap). */
export function findMentioned(text: string, cards: Card[]) {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}+ ]/gu, " ")} `;
  const brands = [...new Set(cards.map((c) => c.brand))].filter((b) => b.length > 2 && t.includes(` ${b.toLowerCase()} `.replace(/[^\p{L}\p{N}+ ]/gu, " ")));
  const words = new Set(t.split(/\s+/).filter((w) => w.length >= 3));
  const found: Card[] = [];
  for (const b of brands) {
    const scored = cards.filter((c) => c.brand === b).map((c) => ({ c, n: c.name.toLowerCase().split(/[^\p{L}\p{N}+]+/u).filter((w) => w.length >= 3 && words.has(w)).length })).filter((x) => x.n > 0).sort((a, b2) => b2.n - a.n);
    found.push(...scored.slice(0, 2).map((x) => x.c));
  }
  return { brands, products: found.slice(0, 8) };
}

export async function scanRoutine(cfg: RoutineConfig, answers: RoutineAnswers, seen: ScanSeen, extra: ScanExtra = {}) {
  const [live, stepMap] = await Promise.all([liveProducts(), getStepMap()]);
  // First scan after launch: classify the catalog in the background (the nightly job keeps it fresh).
  if (stepMap.size < 50) after(async () => { const { buildStepMap } = await import("@/lib/scan-map"); await buildStepMap().catch((e) => console.error("[scan-map]", e)); });
  const cards = toCards(live.list);
  const mentioned = extra.using ? findMentioned(extra.using, cards) : { brands: [] as string[], products: [] as Card[] };
  const prefer = new Set(mentioned.brands.map((b) => b.toLowerCase()));
  const { getProductsDetailed } = await import("@/lib/catalog");
  let built = buildRoutine({ ...cfg, alternatives: 80 }, answers, cards, (p) => (p.id ? stepMap.get(p.id) : undefined));
  if (extra.noRetinoids) {
    const inci = new Map((await getProductsDetailed([...new Set(built.flatMap((b) => b.picks.map((p) => p.id)))]).catch(() => [])).map((d) => [d.id, d.ingredients ?? ""]));
    built = built.map(({ step, picks }) => ({ step, picks: picks.filter((p) => !NOT_IN_PREGNANCY.test(`${p.name} ${inci.get(p.id) ?? ""}`)) }));
  }
  const wide = built.map(({ step, picks }) => ({ step, picks: diversify(picks, prefer) }));
  const ids = [...new Set([...wide.flatMap((w) => w.picks.map((p) => p.id)), ...mentioned.products.map((p) => p.id)])];
  const details = new Map((await getProductsDetailed(ids).catch(() => [])).map((d) => [d.id, d]));
  const { aiScanPlan } = await import("@/lib/routine-ai");
  const plan = await aiScanPlan(seen, wide.map(({ step, picks }) => ({
    id: step.id, name: step.name, time: step.time,
    cands: picks.map((p) => ({ slug: p.slug, name: p.name, brand: p.brand, price: p.price, ingredients: details.get(p.id)?.ingredients, about: details.get(p.id)?.description?.replace(/<[^>]+>/g, " ") })),
  })), {
    using: extra.using, hopes: extra.hopes, budget: extra.budget, profile: extra.profile,
    current: mentioned.products.map((p) => ({ slug: p.slug, name: `${p.brand} ${p.name}`, ingredients: details.get(p.id)?.ingredients })),
  }).catch((e) => (console.error("skin-scan: AI picks failed", e), null));
  const n = cfg.alternatives + 1;
  const steps = wide.map(({ step, picks }) => {
    const ai = plan?.steps.find((x) => x.id === step.id);
    const bySlug = (slug: string) => picks.find((p) => p.slug === slug) ?? mentioned.products.find((p) => p.slug === slug);
    const ordered = ai?.pick ? [bySlug(ai.pick)!, ...ai.alts.map(bySlug).filter((p): p is Card => !!p)] : picks;
    const rest = picks.filter((p) => !ordered.includes(p));
    return { id: step.id, name: step.name, time: step.time, tip: step.tip, why: ai?.why ?? "", skipped: !!plan && !!ai && !ai.pick, keep: !!ai?.keep, picks: [...ordered, ...rest].slice(0, n), left: !!plan && !ai?.pick };
  })
    // When the AI planned the routine, a step it left out or skipped isn't shown at all: the default picks
    // for it could clash with what it decided (e.g. a retinoid at night for someone pregnant).
    .filter((st) => st.picks.length && !st.left)
    .map(({ left: _left, ...st }) => st);
  const keep = (plan?.keep ?? []).map((k) => ({ ...k, product: mentioned.products.find((p) => p.slug === k.slug) })).filter((k) => k.note);
  return { ai: !!plan, summary: plan?.summary ?? "", notes: plan?.notes ?? [], actives: plan?.actives ?? [], phases: plan?.phases ?? [], expect: plan?.expect ?? "", steps, keep, avoid: plan?.avoid ?? [] };
}
