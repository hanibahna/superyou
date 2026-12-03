import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { getGrowth } from "@/lib/growth-store";
import { getRoutine } from "@/lib/site-store";
import { anthropicKey } from "@/lib/extras";

// SuperScan follow-up: after the results, the customer answers optional questions (what they hope to achieve,
// how their skin feels and reacts, what they use, timeline, routine size, budget) and/or types freely.
// The routine is rebuilt from the same reading (sent back by the page, no photo) plus their answers.
// Answers are used for this request only and aren't stored.
export const maxDuration = 90;

const s = (n: number) => z.string().max(n);
const GOALS = {
  clear: "Clearer skin, fewer breakouts", tone: "Fade dark marks, even tone", glow: "More hydration and glow", lines: "Smoother lines, firmer skin",
  calm: "Calmer, less red skin", pores: "Less shine, smaller-looking pores", eyes: "Brighter, less puffy under-eyes", keep: "Keep healthy skin healthy",
} as const;
const wizard = z.object({
  goals: z.array(z.enum(Object.keys(GOALS) as [keyof typeof GOALS, ...(keyof typeof GOALS)[]])).max(3).default([]),
  goalNote: s(300).default(""),
  feel: z.enum(["", "tight", "comfortable", "tzone", "oily"]).default(""),
  reacts: z.enum(["", "rarely", "sometimes", "often"]).default(""),
  using: z.array(z.enum(["nothing", "cleanser", "moisturiser", "spf", "vitc", "retinoid", "acids", "niacinamide", "rx"])).max(9).default([]),
  products: s(500).default(""),
  timeline: z.enum(["", "event", "months", "long"]).default(""),
  life: z.array(z.enum(["pregnant", "sun", "makeup", "fragrance-free", "gym", "screens"])).max(6).default([]),
  size: z.enum(["", "minimal", "balanced", "full"]).default(""),
}).partial();
const body = z.object({
  analysis: z.object({
    skinType: s(40), concerns: z.array(s(80)).max(3), sensitive: z.boolean(), observations: z.array(s(200)).max(5),
    zones: z.array(z.object({ zone: s(30), note: s(200) })).max(5).optional(), redFlags: z.array(s(200)).max(4).optional(),
    findings: z.array(z.object({ issue: s(80), severity: z.enum(["mild", "moderate", "marked"]), zone: s(30).optional() })).max(6).optional(),
    barrier: z.enum(["healthy", "stressed"]).optional(), priorities: z.array(s(120)).max(3).optional(),
  }),
  using: s(800).default(""), hopes: s(600).default(""), budget: z.enum(["any", "low", "mid", "high"]).default("any"),
  wizard: wizard.optional(),
});

const USING: Record<string, string> = { nothing: "nothing / just water or soap", cleanser: "a cleanser", moisturiser: "a moisturiser", spf: "sunscreen", vitc: "vitamin C", retinoid: "retinol or another retinoid", acids: "exfoliating acids (AHA/BHA)", niacinamide: "niacinamide", rx: "a prescription skin treatment from a doctor" };
const LIFE: Record<string, string> = { pregnant: "Pregnant, breastfeeding or trying to conceive", sun: "Spends a lot of time in the sun", makeup: "Wears make-up most days", "fragrance-free": "Prefers fragrance-free products", gym: "Works out / sweats a lot", screens: "Long hours at screens, short nights" };

export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "skinscan-refine", 20);
  if (tooMany) return tooMany;
  const [g, cfg] = await Promise.all([getGrowth(), getRoutine()]);
  if (!g.skinScan.enabled) return NextResponse.json({ error: "Skin scan is switched off" }, { status: 404 });
  if (!(await anthropicKey())) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Please check what you typed" }, { status: 400 });
  const { analysis: a, budget } = p.data;
  const w = p.data.wizard ?? {};
  // Everything typed or picked becomes plain sentences for the AI and the shortlist.
  const hopes = [w.goals?.map((k, i) => `${i + 1}. ${GOALS[k]}`).join("; "), w.goalNote, p.data.hopes].filter((x) => x?.trim()).join(". ");
  const using = [w.using?.length ? `Uses: ${w.using.map((k) => USING[k]).join(", ")}` : "", w.products, p.data.using].filter((x) => x?.trim()).join(". ");
  const profile = [
    w.feel ? `By midday their skin feels: ${{ tight: "tight or dry", comfortable: "comfortable", tzone: "shiny on the T-zone only", oily: "shiny all over" }[w.feel]}` : "",
    w.reacts ? `New products: ${{ rarely: "rarely react", sometimes: "sometimes sting or redden", often: "often react; very reactive skin" }[w.reacts]}` : "",
    w.timeline ? `Timeline: ${{ event: "wants visible results within a month (an event coming up): favour quick wins (hydration, glow, calm) and don't start strong new actives right before it", months: "results over 2–3 months", long: "long-term care, no rush" }[w.timeline]}` : "",
    ...(w.life ?? []).map((k) => LIFE[k]),
    w.size ? `Routine size wanted: ${{ minimal: "minimal (3 steps: cleanser, moisturiser, SPF + at most one active)", balanced: "balanced (4–5 steps)", full: "full morning and evening routine" }[w.size]}` : "",
  ].filter(Boolean);
  if (!hopes && !using && !profile.length && budget === "any") return NextResponse.json({ error: "Answer at least one question" }, { status: 400 });

  // How the skin feels beats how it looked: it decides the skin type for the shortlist.
  const felt = w.feel ? ({ tight: "dry", comfortable: "normal", tzone: "combination", oily: "oily" } as const)[w.feel] : undefined;
  const type = (felt && cfg.skinTypes.find((t) => t.id === felt)) || cfg.skinTypes.find((t) => t.label.toLowerCase() === a.skinType.toLowerCase() || t.id === a.skinType.toLowerCase());
  const concernLabels = new Set(cfg.concernOptions.map((c) => c.label));
  // Their hopes also steer the shortlist (goal and concern words), the AI then reads the full sentences.
  const hl = hopes.toLowerCase();
  const goals = cfg.goals.filter((gl) => gl.keywords.some((k) => hl.includes(k.toLowerCase())) || hl.includes(gl.label.toLowerCase().split(" ")[0])).map((gl) => gl.label).slice(0, 2);
  const GOAL_CONCERN: Record<string, string> = { clear: "acne", tone: "pigmentation", glow: "dryness", lines: "anti-aging", calm: "redness", pores: "oily-skin" };
  const picked = (w.goals ?? []).map((k) => GOAL_CONCERN[k]).filter(Boolean);
  const fromGoals = picked.flatMap((slug) => cfg.concernOptions.filter((c) => c.concerns.includes(slug)).map((c) => c.label));
  const fromText = cfg.concernOptions.filter((c) => c.keywords.some((k) => hl.includes(k.toLowerCase()))).map((c) => c.label);
  const fromHopes = [...fromGoals, ...fromText];
  const sensitive = a.sensitive || w.reacts === "often" || a.barrier === "stressed";
  const answers = {
    skinType: type?.id ?? "normal",
    // Their own goals first (they decide what matters), then what the scan saw.
    concerns: [...new Set([...fromHopes, ...a.concerns.filter((c) => concernLabels.has(c))])].slice(0, 3),
    goals, sensitive, budget, length: (w.size === "minimal" ? "essential" : "full") as "essential" | "full",
  };
  const seen = { skinType: type?.label ?? a.skinType, concerns: answers.concerns, sensitive, observations: a.observations, zones: a.zones ?? [], redFlags: a.redFlags ?? [], findings: a.findings, barrier: a.barrier, priorities: a.priorities };
  const { scanRoutine } = await import("@/lib/scan-routine");
  const r = await scanRoutine(cfg, answers, seen, { using, hopes, budget, profile, noRetinoids: (w.life ?? []).includes("pregnant") });
  return NextResponse.json({ ...r, keep: r.keep.map((k) => ({ note: k.note, product: k.product ? { slug: k.product.slug, name: k.product.name, brand: k.product.brand } : null })) });
}
