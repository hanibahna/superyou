// A routine the shopper can keep: workout + supplements (/fitness/), skin routine finder (/routine/) or SuperScan.
// Saved with /api/plans, sent by email or WhatsApp, opened at /plans/<id>/ and downloaded as an Excel workbook.

export type PlanKind = "workout" | "skin" | "scan";

export type PlanItem = {
  name: string;
  /** Sets × reps, amount, or how to use. */
  detail?: string;
  /** When to do or take it ("After training", "Morning"). */
  when?: string;
  /** Exercise animation (ex:squat) or how-to-use animation (use:serum). */
  anim?: string;
  product?: { name: string; brand: string; slug: string };
  optional?: boolean;
};

export type PlanSection = { title: string; tag?: string; note?: string; items: PlanItem[] };

export type Plan = {
  kind: PlanKind;
  title: string;
  intro?: string;
  sections: PlanSection[];
  /** Where to rebuild or shop it on the site (relative). */
  source?: string;
};

export const PLAN_KIND_LABEL: Record<PlanKind, string> = { workout: "Workout & supplement plan", skin: "Skin routine", scan: "SuperScan routine" };

/** Exercise name → animation key (the figure's movement). */
export function exerciseAnim(name: string): string | undefined {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [
    [/plank/, "plank"],
    [/push-?up|bench press|incline .*press|chest press/, "press"],
    [/overhead press|shoulder press/, "ohp"],
    [/pull-?up|pulldown/, "pulldown"],
    [/face pull|cable row|seated .*row/, "cablerow"],
    [/\brow\b/, "row"],
    [/romanian|deadlift|hip hinge/, "deadlift"],
    [/hip thrust|glute bridge/, "bridge"],
    [/jumping jack/, "jack"],
    [/lunge|split squat|step-?up/, "lunge"],
    [/squat|leg press/, "squat"],
    [/leg curl/, "legcurl"],
    [/calf raise/, "calf"],
    [/knee raise/, "kneeraise"],
    [/lateral raise/, "lateral"],
    [/curl/, "curl"],
    [/triceps|pushdown/, "pushdown"],
    [/stretch|cool down|warm-?up/, "stretch"],
    [/\brun|running|cardio|walk|stride|tempo|pace/, "run"],
    [/ride|bike|cycling|rower|interval|30 s hard/, "bike"],
  ];
  for (const [re, key] of rules) if (re.test(n)) return `ex:${key}`;
  return undefined;
}

/** Routine step or supplement → how-to-use animation key. */
export function howToAnim(idOrText: string): string | undefined {
  const n = idOrText.toLowerCase();
  const rules: [RegExp, string][] = [
    [/^cleanser$|cleans|face wash|micellar/, "cleanser"],
    [/^toner$|toner|tonic|exfoliant|aha|bha|peel/, "toner"],
    [/^serum$|serum|ampoule|essence/, "serum"],
    [/^eye$|eye/, "eye"],
    [/^spf$|sunscreen|spf|sun/, "spf"],
    [/^night$|night|retinol|retinal|overnight/, "night"],
    [/mask/, "mask"],
    [/^moisturiser$|moistur|cream|emulsion/, "moisturiser"],
    [/creatine/, "creatine"],
    [/pre-?workout|caffeine|coffee/, "preworkout"],
    [/electrolyte|hydration|gel/, "electrolytes"],
    [/casein|before bed/, "casein"],
    [/bar\b|snack/, "bar"],
    [/protein|whey|vegan/, "shake"],
    [/amino|bcaa|eaa|glutamine/, "aminos"],
    [/capsule|tablet|vitamin|omega|carnitine/, "capsule"],
  ];
  for (const [re, key] of rules) if (re.test(n)) return `use:${key}`;
  return undefined;
}
