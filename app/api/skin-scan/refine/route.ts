import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { getGrowth } from "@/lib/growth-store";
import { getRoutine } from "@/lib/site-store";
import { anthropicKey } from "@/lib/extras";

// SuperScan follow-up: after the results, the customer says what they use now and what they hope for.
// The routine is rebuilt from the same reading (sent back by the page, no photo) plus their words.
export const maxDuration = 90;

const s = (n: number) => z.string().max(n);
const body = z.object({
  analysis: z.object({
    skinType: s(40), concerns: z.array(s(80)).max(3), sensitive: z.boolean(), observations: z.array(s(200)).max(5),
    zones: z.array(z.object({ zone: s(30), note: s(200) })).max(5).optional(), redFlags: z.array(s(200)).max(4).optional(),
  }),
  using: s(800), hopes: s(600), budget: z.enum(["any", "low", "mid", "high"]).default("any"),
});

export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "skinscan-refine", 20);
  if (tooMany) return tooMany;
  const [g, cfg] = await Promise.all([getGrowth(), getRoutine()]);
  if (!g.skinScan.enabled) return NextResponse.json({ error: "Skin scan is switched off" }, { status: 404 });
  if (!(await anthropicKey())) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Please check what you typed" }, { status: 400 });
  const { analysis: a, using, hopes, budget } = p.data;
  if (!using.trim() && !hopes.trim()) return NextResponse.json({ error: "Tell us what you use or what you hope for" }, { status: 400 });
  const type = cfg.skinTypes.find((t) => t.label.toLowerCase() === a.skinType.toLowerCase() || t.id === a.skinType.toLowerCase());
  const concernLabels = new Set(cfg.concernOptions.map((c) => c.label));
  // Their hopes also steer the shortlist (goal and concern words), the AI then reads the full sentence.
  const hl = hopes.toLowerCase();
  const goals = cfg.goals.filter((gl) => gl.keywords.some((k) => hl.includes(k.toLowerCase())) || hl.includes(gl.label.toLowerCase().split(" ")[0])).map((gl) => gl.label).slice(0, 2);
  const extraConcerns = cfg.concernOptions.filter((c) => c.keywords.some((k) => hl.includes(k.toLowerCase()))).map((c) => c.label);
  const answers = {
    skinType: type?.id ?? "normal",
    concerns: [...new Set([...a.concerns.filter((c) => concernLabels.has(c)), ...extraConcerns])].slice(0, 3),
    goals, sensitive: a.sensitive, budget, length: "full" as const,
  };
  const seen = { skinType: type?.label ?? a.skinType, concerns: answers.concerns, sensitive: a.sensitive, observations: a.observations, zones: a.zones ?? [], redFlags: a.redFlags ?? [] };
  const { scanRoutine } = await import("@/lib/scan-routine");
  const r = await scanRoutine(cfg, answers, seen, { using, hopes, budget });
  return NextResponse.json({ ...r, keep: r.keep.map((k) => ({ note: k.note, product: k.product ? { slug: k.product.slug, name: k.product.name, brand: k.product.brand } : null })) });
}
