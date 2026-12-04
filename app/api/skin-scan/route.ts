import { limited } from "@/lib/ratelimit";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getGrowth } from "@/lib/growth-store";
import { getRoutine } from "@/lib/site-store";
import { anthropicKey } from "@/lib/extras";

// AI 3D skin scan: front + side photos from the guided face scan are read once by an AI vision model (photo never stored), the result
// is mapped to the routine finder's answers, and a routine is built from products in stock.
// Needs ANTHROPIC_API_KEY (optional ANTHROPIC_MODEL). Cosmetic guidance only, not a diagnosis.
export const maxDuration = 120; // reading the photos, then matching against the catalog

const img = z.string().regex(/^data:image\/(jpeg|png|webp);base64,/).max(6_000_000);
const bodySchema = z.object({ image: img, sides: z.array(img.max(2_500_000)).max(4).default([]), meta: z.object({ depth: z.boolean(), distanceCm: z.number(), light: z.number(), colorTemp: z.number() }).partial().optional() });

export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "skinscan", 20);
  if (tooMany) return tooMany;
  const [g, cfg] = await Promise.all([getGrowth(), getRoutine()]);
  if (!g.skinScan.enabled) return NextResponse.json({ error: "Skin scan is switched off" }, { status: 404 });
  const key = await anthropicKey();
  if (!key) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Please upload a JPG or PNG photo under 4 MB" }, { status: 400 });
  const [, mediaType, data] = parsed.data.image.match(/^data:(image\/\w+);base64,(.+)$/)!;

  const extra = parsed.data.sides.map((u) => u.match(/^data:(image\/\w+);base64,(.+)$/)!).map(([, m, d]) => ({ type: "image" as const, source: { type: "base64" as const, media_type: m, data: d } }));
  const m = parsed.data.meta;
  const depthNote = m?.depth ? ` Captured with the iPhone Face ID (TrueDepth) camera at about ${Math.round(m.distanceCm ?? 0)} cm; measured light ${Math.round(m.light ?? 0)} lumens (1000 is normal indoor light) at ${Math.round(m.colorTemp ?? 0)} K colour temperature: allow for warm or cool light when judging redness and tone, and lower confidence if the light was dim.` : "";
  const types = cfg.skinTypes.map((s) => s.id);
  const concerns = cfg.concernOptions.map((c) => c.label);
  const prompt = `You are a cosmetic skin assessor working alongside pharmacists in a beauty and parapharmacy shop. Assess this selfie${extra.length ? ` (photo 1 is the front of the face; the other ${extra.length} photo${extra.length > 1 ? "s are" : " is"} the same face from a guided 3D scan, turned to each side and with the chin up and down: use them for the cheeks, jawline, sides of the nose, forehead and under the chin, which a front photo shows poorly)` : ""} the way a cosmetic dermatologist does a visual skin exam, but stay strictly cosmetic: no diagnoses, no medical treatment, never guess age, ethnicity, gender or identity.${depthNote}

Method, the way a dermatologist examines skin (think through it, but output only the JSON):
1. Photo quality first: is a face clearly visible, in focus, evenly lit, without heavy make-up or beauty filters? If not usable, return {"ok":false,"reason":"short tip to retake"}.
2. Look zone by zone: forehead, nose, cheeks, chin/jaw, under-eyes, using every angle you were given.
3. Describe each finding precisely, as a dermatologist would note it, but in plain words:
   - Blemishes: comedones (blackheads/whiteheads) vs inflamed red spots vs deeper painful-looking ones; roughly how many and where (jaw/chin pattern vs forehead vs cheeks).
   - Marks: flat brown or red marks left by old spots, vs sun-type spots, vs larger symmetric patches on cheeks/forehead/upper lip.
   - Redness: around spots only, vs diffuse on cheeks/nose, vs visible small vessels, vs flaky red patches.
   - Barrier: dehydration (fine crisscross lines, dull, tight-looking), flaking, shine with dryness underneath.
   - Oil and pores: where the shine is, how visible the pores are.
   - Ageing: expression lines only vs lines at rest, loss of firmness, texture.
   - Under-eyes: brown shadows vs bluish/purple vs hollowness vs puffiness.
4. Grade each finding mild, moderate or marked. Don't exaggerate: most people have mostly mild findings.
5. Classify the overall skin type from the pattern (e.g. shine only on the T-zone = combination). Note when skin looks oily but dehydrated.
6. Decide the barrier state: "stressed" if there is diffuse redness, flaking, dehydration or signs of over-use of actives; else "healthy". A stressed barrier must be calmed before strong actives.
7. Decide treatment priorities in the order a dermatologist would: anything for a doctor first, then a stressed barrier, then the most visible concern, then the rest. Sunscreen is always part of the plan.
8. Rate how confident you are, given the photo (lighting, angle, resolution, make-up).
9. Red flags: anything that should be seen by a doctor rather than treated with cosmetics (a mole or spot that looks irregular, bleeding, very inflamed or widespread deep spots, possible scarring acne, open sores, swelling, signs of infection, a rash with blisters). If present, list them plainly and gently.

Return only JSON:
{"ok":true,
 "skinType": one of ${JSON.stringify(types)},
 "concerns": up to 3 of ${JSON.stringify(concerns)}, most important first,
 "sensitive": true|false (visible redness or irritation),
 "zones": [{"zone":"forehead|nose|cheeks|chin|under-eyes","note":"short visible finding"}] (only zones with something worth saying, max 5),
 "findings": [{"issue":"short name, e.g. 'Inflamed spots on the jaw'","severity":"mild"|"moderate"|"marked","zone":"where"}] (max 6, most important first),
 "scores": {"hydration":0-100,"oilBalance":0-100,"clarity":0-100,"evenTone":0-100,"calm":0-100,"smoothness":0-100,"firmness":0-100} (100 = no visible issue; most healthy skin scores 60-90; be realistic, not harsh),
 "barrier": "healthy"|"stressed",
 "priorities": ["1 to 3 short items in the order to tackle them, e.g. 'Calm and repair the barrier first'"],
 "observations": ["3 to 5 short plain-English observations, e.g. 'some shine on the forehead and nose'"],
 "confidence": "high"|"medium"|"low",
 "photoTips": "one short tip to get a better reading next time, or empty",
 "redFlags": ["plain-language reasons to see a doctor or pharmacist, empty if none"],
 "advice": "one friendly sentence; if redFlags is not empty, recommend seeing a doctor or pharmacist before starting new products"}`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 2200,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: mediaType, data } }, ...extra, { type: "text", text: prompt }] }],
    }),
    signal: AbortSignal.timeout(55_000),
  }).catch((e) => (console.error("skin-scan: AI request failed", e), null));
  if (!res?.ok) {
    if (res) console.error("skin-scan: AI error", res.status, (await res.text().catch(() => "")).slice(0, 500));
    // A wrong or expired key reads to the shopper as "not switched on", not as a broken scan.
    if (res && (res.status === 401 || res.status === 403)) return NextResponse.json({ error: "not_configured" }, { status: 503 });
    return NextResponse.json({ error: "The skin scan is busy, please try again or use the quiz" }, { status: 502 });
  }
  const out = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = out.content?.find((c) => c.type === "text")?.text ?? "";
  let a: { ok: boolean; reason?: string; skinType?: string; concerns?: string[]; sensitive?: boolean; observations?: string[]; advice?: string; zones?: { zone: string; note: string }[]; confidence?: string; photoTips?: string; redFlags?: string[]; findings?: { issue: string; severity: string; zone?: string }[]; scores?: Record<string, number>; barrier?: string; priorities?: string[] };
  try {
    a = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    return NextResponse.json({ error: "We couldn't read that photo. Try again in daylight, facing the camera." }, { status: 422 });
  }
  if (!a.ok) return NextResponse.json({ error: "We couldn't see your face clearly. Scan again facing a window, face inside the circle, no filters." }, { status: 422 });

  const answers = {
    skinType: types.includes(a.skinType ?? "") ? a.skinType! : "normal",
    concerns: (a.concerns ?? []).filter((c) => concerns.includes(c)).slice(0, 3),
    goals: [], sensitive: !!a.sensitive, budget: "any" as const, length: "full" as const,
  };
  const { cleanReading } = await import("@/lib/scan-routine");
  const extraReading = cleanReading(a);
  const analysisFor = { skinType: cfg.skinTypes.find((s) => s.id === answers.skinType)?.label ?? answers.skinType, concerns: answers.concerns, sensitive: answers.sensitive || extraReading.barrier === "stressed", observations: (a.observations ?? []).slice(0, 5), zones: (a.zones ?? []).slice(0, 5), redFlags: (a.redFlags ?? []).slice(0, 4), ...extraReading };
  const { scanRoutine } = await import("@/lib/scan-routine");
  const r = await scanRoutine(cfg, answers, analysisFor);
  await (await import("@/lib/scan-stats")).countScan().catch(() => {});
  const { CLINIC, publicProcedure, treatmentsFor } = await import("@/lib/clinic");
  // Clinic treatments are pending (Admin › Services): nothing is suggested while they are off.
  const clinicOn = (await (await import("@/lib/site-store")).getServices()).clinicOn === true;
  const treatments = !clinicOn || a.redFlags?.length ? [] : treatmentsFor({ concerns: answers.concerns, observations: a.observations, zones: a.zones, sensitive: answers.sensitive }).map(publicProcedure);
  return NextResponse.json({ ai: r.ai, summary: r.summary, notes: r.notes, actives: r.actives, phases: r.phases, expect: r.expect, clinic: { partner: CLINIC.partner, mock: CLINIC.mock, note: CLINIC.note }, treatments, analysis: { skinType: cfg.skinTypes.find((s) => s.id === answers.skinType)?.label, concerns: answers.concerns, sensitive: answers.sensitive, observations: (a.observations ?? []).slice(0, 5), advice: a.advice ?? "", zones: (a.zones ?? []).slice(0, 5), confidence: ["high", "medium", "low"].includes(a.confidence ?? "") ? a.confidence : "medium", photoTips: a.photoTips ?? "", redFlags: (a.redFlags ?? []).slice(0, 4), ...extraReading }, steps: r.steps });
}
