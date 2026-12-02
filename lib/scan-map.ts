import "server-only";

// Which routine step(s) each skincare product is, for SuperScan and the routine finder.
// Product names alone miss a lot ("CE Ferulic", "Phloretin CF", "A.G.E. Interrupter", "Triple Lipid
// Restore"…), so each product is read in three passes: its name, then its description and directions,
// then, for what is still unclear, Claude reads brand + name + description in batches. The result is kept
// in Redis (scan:steps, id → "serum,night" or "none") and rebuilt nightly for new or changed products.

import { db } from "@/lib/db";
import type { RoutineConfig } from "@/lib/routine";

const KEY = "scan:steps";
const META = "scan:steps:meta";
const g = globalThis as unknown as { __scanMap?: { at: number; map: Map<string, string[]> } };

/** Description words per step, beyond the step's own name keywords. */
const TEXT_HINTS: Record<string, string[]> = {
  cleanser: ["cleanser", "cleansing", "face wash", "micellar", "foaming", "rinse off", "rinse thoroughly", "remove impurities", "removes make-up", "makeup remover", "lather"],
  toner: ["toner", "tonic", "exfoliat", "peel", "glycolic", "lactic acid", "mandelic", "salicylic acid solution", "resurfac", "cotton pad"],
  serum: ["serum", "sérum", "ampoule", "concentrate", "booster", "antioxidant", "drops", "dropper", "vitamin c", "ascorbic", "hyaluronic acid serum", "treatment gel"],
  eye: ["eye contour", "eye area", "under-eye", "dark circles", "puffiness", "crow's feet", "orbital"],
  moisturiser: ["moisturi", "cream", "crème", "emulsion", "balm", "hydrating fluid", "replenish", "barrier repair", "lipid", "daily care"],
  spf: ["spf", "sunscreen", "sun protection", "uva", "uvb", "broad spectrum", "photoprotect"],
  night: ["at night", "in the evening", "overnight", "retinol", "retinal", "retinoid", "night cream", "while you sleep"],
};
const NOT_FACE = ["body", "hair", "scalp", "shampoo", "foot", "feet", "nail", "intimate", "baby", "nappy", "diaper", "lip balm", "hand cream", "shaving", "deodorant", "self-tan", "self tan", "tattoo"];

type P = { id: string; name: string; brand: string; category: string; shape?: string; status: string };
type D = { description?: string; howToUse?: string };
const low = (s: string) => s.toLowerCase();
const strip = (s = "") => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

/** Rules: the name first (the routine's own step keywords), then the description and directions. */
export function classifyByRules(p: P, d: D | undefined, cfg: RoutineConfig): string[] | null {
  const n = low(p.name);
  const byName = cfg.steps.filter((s) => s.keywords.some((k) => n.includes(low(k))) && !s.exclude.some((k) => n.includes(low(k)))).map((s) => s.id);
  if (byName.length) return byName;
  const text = low(`${strip(d?.description).slice(0, 500)} ${strip(d?.howToUse).slice(0, 300)}`);
  if (!text.trim()) return p.shape === "dropper" ? ["serum"] : null;
  if (NOT_FACE.some((k) => n.includes(k))) return [];
  const scores = cfg.steps.map((s) => ({ id: s.id, n: (TEXT_HINTS[s.id] ?? s.keywords).filter((k) => text.includes(low(k))).length + (s.id === "serum" && p.shape === "dropper" ? 1 : 0) }));
  const best = Math.max(...scores.map((s) => s.n));
  if (best < 2) return null; // too thin to call: let the AI read it
  // The strongest step, plus "night" or "spf" when the text clearly says so too.
  const out = scores.filter((s) => s.n === best).map((s) => s.id);
  for (const extra of ["night", "spf"]) if (!out.includes(extra) && (scores.find((s) => s.id === extra)?.n ?? 0) >= 2) out.push(extra);
  return out.slice(0, 2);
}

async function aiClassify(items: { p: P; d?: D }[], cfg: RoutineConfig): Promise<Map<string, string[]>> {
  const { anthropicKey } = await import("@/lib/extras");
  const key = await anthropicKey();
  const out = new Map<string, string[]>();
  if (!key || !items.length) return out;
  const steps = cfg.steps.map((s) => `${s.id} (${s.name}, ${s.time})`).join(", ");
  const list = items.map(({ p, d }, i) => `${i}. ${p.brand} | ${p.name} | ${strip(d?.description).slice(0, 180)}`).join("\n");
  const prompt = `Classify each facial skincare product into the routine step(s) it is used as. Steps: ${steps}. Use "none" for anything that is not a facial skincare product used in one of these steps (body, hair, make-up, lips, hands, tools, kits of many items, supplements).
A product can have at most 2 steps (e.g. a retinol serum used at night: "serum,night"; a day cream with SPF: "moisturiser,spf").

${list}

Reply with JSON only, one entry per number: {"0":"serum","1":"none",...}`;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_FAST_MODEL || "claude-haiku-5-5", max_tokens: 4000, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!r?.ok) return out;
  const j = (await r.json().catch(() => ({}))) as { content?: { text?: string }[] };
  const t = (j.content ?? []).map((c) => c.text ?? "").join("");
  let o: Record<string, string> = {};
  try { o = JSON.parse(t.match(/\{[\s\S]*\}/)?.[0] ?? "{}"); } catch { return out; }
  const ids = new Set(cfg.steps.map((s) => s.id));
  items.forEach(({ p }, i) => {
    const v = String(o[String(i)] ?? "");
    if (!v) return;
    out.set(p.id, v === "none" ? [] : v.split(",").map((x) => x.trim()).filter((x) => ids.has(x)).slice(0, 2));
  });
  return out;
}

/** Classify every facial skincare product not classified yet (or changed). Safe to run repeatedly. */
export async function buildStepMap(opts: { full?: boolean; aiLimit?: number } = {}) {
  const [{ getIndex, getProductsDetailed }, { getRoutine }] = await Promise.all([import("@/lib/catalog"), import("@/lib/site-store")]);
  const [idx, cfg] = await Promise.all([getIndex(), getRoutine()]);
  const cats = new Set(cfg.steps.flatMap((s) => s.categories));
  const products = idx.all.filter((p) => p.status === "active" && cats.has(p.category));
  const have = opts.full ? new Map<string, string>() : new Map(Object.entries(await hgetall(KEY)));
  const stamp = (p: { updatedAt?: string }) => p.updatedAt ?? "";
  const metaRaw = await hgetall(META);
  const todo = products.filter((p) => !have.has(p.id) || metaRaw[p.id] !== stamp(p));
  const unclear: { p: P; d?: D }[] = [];
  let byRules = 0, byAi = 0;
  for (let i = 0; i < todo.length; i += 200) {
    const part = todo.slice(i, i + 200);
    const det = new Map((await getProductsDetailed(part.map((p) => p.id))).map((d) => [d.id, d]));
    const writes: string[] = [], metas: string[] = [];
    for (const p of part) {
      const d = det.get(p.id);
      const r = classifyByRules(p, d, cfg);
      if (r) { writes.push(p.id, r.join(",") || "none"); metas.push(p.id, stamp(p)); byRules++; }
      else unclear.push({ p, d: d ? { description: d.description } : undefined });
    }
    if (writes.length) await db.pipeline([["HSET", KEY, ...writes], ["HSET", META, ...metas]]);
  }
  // AI for the names and texts the rules can't call, 80 at a time, a few batches in parallel.
  const limit = Math.min(unclear.length, opts.aiLimit ?? 1600);
  const batches: { p: P; d?: D }[][] = [];
  for (let i = 0; i < limit; i += 80) batches.push(unclear.slice(i, i + 80));
  for (let i = 0; i < batches.length; i += 4) {
    const res = await Promise.all(batches.slice(i, i + 4).map((b) => aiClassify(b, cfg).catch(() => new Map<string, string[]>())));
    const writes: string[] = [], metas: string[] = [];
    for (const m of res) for (const [id, steps] of m) { writes.push(id, steps.join(",") || "none"); metas.push(id, stamp(idx.byId.get(id) ?? {})); byAi++; }
    if (writes.length) await db.pipeline([["HSET", KEY, ...writes], ["HSET", META, ...metas]]);
  }
  g.__scanMap = undefined;
  const summary = { products: products.length, checked: todo.length, byRules, byAi, left: unclear.length - byAi, at: new Date().toISOString() };
  await db.cmd(["SET", "scan:steps:last", JSON.stringify(summary)]);
  return summary;
}

async function hgetall(key: string): Promise<Record<string, string>> {
  const flat = (await db.cmd<string[] | null>(["HGETALL", key]).catch(() => null)) ?? [];
  const o: Record<string, string> = {};
  for (let i = 0; i < flat.length; i += 2) o[flat[i]] = flat[i + 1];
  return o;
}

/** id → steps (empty = not a facial skincare step). Products not in the map fall back to the name rules. */
export async function getStepMap(): Promise<Map<string, string[]>> {
  if (g.__scanMap && Date.now() - g.__scanMap.at < 10 * 60_000) return g.__scanMap.map;
  const o = await hgetall(KEY);
  const map = new Map(Object.entries(o).map(([id, v]) => [id, v === "none" ? [] : v.split(",")]));
  g.__scanMap = { at: Date.now(), map };
  return map;
}
