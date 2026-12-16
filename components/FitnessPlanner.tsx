"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/format";
import { useT } from "@/lib/site-context";
import type { CardItem } from "@/lib/listing";
import { useShop } from "@/lib/store";
import { ExerciseAnim } from "@/components/anim/ExerciseAnim";
import { HowToAnim } from "@/components/anim/HowToAnim";
import { PlanTools } from "@/components/PlanTools";
import { exerciseAnim, howToAnim, type Plan } from "@/lib/plan-types";

// Workout routine + supplement routine for a goal and a number of training days. General guidance for healthy
// adults, in line with ACSM training guidelines and the International Society of Sports Nutrition position
// stands; not medical advice. The products are real, in stock picks from Sports Nutrition (passed by the page).

export type Pick = { slug: string; name: string; brand: string; price: number; image: string; options: number; card?: CardItem };
type Goal = "muscle" | "lean" | "endurance" | "fit";
type Days = 3 | 4 | 5;
type Ex = [name: string, dose: string];
type Day = { title: string; note?: string; items: Ex[] };

const GOALS: { id: Goal; label: string; hint: string }[] = [
  { id: "muscle", label: "Build muscle", hint: "Strength and size" },
  { id: "lean", label: "Get lean", hint: "Lose fat, keep muscle" },
  { id: "endurance", label: "Endurance", hint: "Running, cycling, football" },
  { id: "fit", label: "General fitness", hint: "Feel fit and strong" },
];

const A: Day = { title: "Full body A", items: [["Squat (or leg press)", "3 × 8–10"], ["Bench press (or push-ups)", "3 × 8–10"], ["Seated cable row", "3 × 10–12"], ["Romanian deadlift", "3 × 10"], ["Plank", "3 × 30–45 s"]] };
const B: Day = { title: "Full body B", items: [["Deadlift (or hip thrust)", "3 × 6–8"], ["Overhead press", "3 × 8–10"], ["Lat pulldown (or pull-ups)", "3 × 8–12"], ["Walking lunges", "3 × 10 per leg"], ["Biceps curl + triceps pushdown", "2 × 12 each"]] };
const UP: Day = { title: "Upper body", items: [["Bench press", "4 × 6–10"], ["Barbell or dumbbell row", "4 × 8–10"], ["Overhead press", "3 × 8–10"], ["Lat pulldown", "3 × 10–12"], ["Lateral raise", "3 × 12–15"], ["Curls + triceps", "2 × 12 each"]] };
const LO: Day = { title: "Lower body", items: [["Squat", "4 × 6–10"], ["Romanian deadlift", "3 × 8–10"], ["Leg press", "3 × 10–12"], ["Leg curl", "3 × 12"], ["Calf raise", "3 × 12–15"], ["Hanging knee raise", "3 × 12"]] };
const PUSH: Day = { title: "Push", items: [["Bench press", "4 × 6–10"], ["Incline dumbbell press", "3 × 8–12"], ["Overhead press", "3 × 8–10"], ["Lateral raise", "3 × 12–15"], ["Triceps pushdown", "3 × 12"]] };
const PULL: Day = { title: "Pull", items: [["Pull-ups or lat pulldown", "4 × 6–10"], ["Barbell row", "3 × 8–10"], ["Seated cable row", "3 × 10–12"], ["Face pull", "3 × 15"], ["Biceps curl", "3 × 10–12"]] };
const LEGS: Day = { title: "Legs", items: [["Squat", "4 × 6–10"], ["Romanian deadlift", "3 × 8–10"], ["Walking lunges", "3 × 10 per leg"], ["Leg curl", "3 × 12"], ["Calf raise", "4 × 12–15"]] };
const CARDIO: Day = { title: "Cardio", note: "Brisk walk, bike or cross-trainer at a pace where you can still talk.", items: [["Steady cardio", "30–40 min"], ["Stretching", "5–10 min"]] };
const HIIT: Day = { title: "Intervals", note: "Warm up 5 min, then repeat; easy pace between rounds.", items: [["30 s hard / 90 s easy (bike, rower or running)", "8–10 rounds"], ["Cool down", "5 min"]] };
const CIRCUIT: Day = { title: "Full-body circuit", note: "Go round the circuit 3 times, resting 1–2 min between rounds.", items: [["Goblet squat", "12"], ["Push-ups (on knees if needed)", "10"], ["Dumbbell row", "12 per arm"], ["Glute bridge", "15"], ["Plank", "30 s"], ["Jumping jacks or step-ups", "40 s"]] };
const EASY: Day = { title: "Easy run", note: "Conversation pace; this builds your base.", items: [["Easy run or ride", "30–45 min"], ["Strides", "4 × 20 s"]] };
const TEMPO: Day = { title: "Tempo / intervals", items: [["Warm-up", "10 min easy"], ["Comfortably hard pace", "3 × 8 min, 2 min easy between"], ["Cool down", "10 min"]] };
const LONG: Day = { title: "Long session", note: "Add about 10% a week, no more.", items: [["Long easy run or ride", "60–90 min"]] };
const STRENGTH_E: Day = { title: "Strength for endurance", items: [["Split squat", "3 × 8 per leg"], ["Romanian deadlift", "3 × 8"], ["Step-ups", "3 × 10 per leg"], ["Calf raise", "3 × 15"], ["Side plank", "3 × 30 s per side"]] };

const PLANS: Record<Goal, Record<Days, Day[]>> = {
  muscle: { 3: [A, B, A], 4: [UP, LO, UP, LO], 5: [PUSH, PULL, LEGS, UP, LO] },
  lean: { 3: [A, HIIT, B], 4: [A, CARDIO, B, HIIT], 5: [A, CARDIO, B, HIIT, CIRCUIT] },
  endurance: { 3: [EASY, STRENGTH_E, LONG], 4: [EASY, TEMPO, STRENGTH_E, LONG], 5: [EASY, TEMPO, STRENGTH_E, EASY, LONG] },
  fit: { 3: [CIRCUIT, CARDIO, CIRCUIT], 4: [A, CARDIO, B, CIRCUIT], 5: [A, CARDIO, B, HIIT, CIRCUIT] },
};

const WEEK: Record<Days, string[]> = { 3: ["Mon", "Wed", "Fri"], 4: ["Mon", "Tue", "Thu", "Fri"], 5: ["Mon", "Tue", "Wed", "Fri", "Sat"] };

// When to take what, per goal. `shop` = which Sports Nutrition sub-collection to show picks from.
type Step = { when: string; what: string; why: string; shop?: string; optional?: boolean };
const SUPPS: Record<Goal, Step[]> = {
  muscle: [
    { when: "Every day, any time", what: "Creatine monohydrate, 3–5 g", why: "The most researched supplement for strength and muscle. Take it daily, training days or not.", shop: "creatine" },
    { when: "20–30 min before training", what: "Pre-workout or a coffee", why: "Caffeine helps you train harder. Skip it within 6 hours of bedtime.", shop: "pre-workout", optional: true },
    { when: "After training", what: "Whey protein, 20–40 g", why: "Helps you reach your daily protein (about 1.6–2 g per kg of body weight).", shop: "protein" },
    { when: "Snack", what: "Protein bar", why: "An easy way to add protein between meals.", shop: "protein-snacks", optional: true },
    { when: "Before bed", what: "Casein or a protein snack", why: "Slow protein overnight if you train late or eat little protein at dinner.", shop: "protein", optional: true },
  ],
  lean: [
    { when: "Breakfast or after training", what: "Whey protein, 20–40 g", why: "High protein (about 1.6–2.2 g per kg) helps keep muscle while you eat less and keeps you full.", shop: "protein" },
    { when: "Every day", what: "Creatine monohydrate, 3–5 g", why: "Helps keep strength in the gym while you diet.", shop: "creatine", optional: true },
    { when: "Snack", what: "Protein bar instead of sweets", why: "Check calories and sugar on the label.", shop: "protein-snacks" },
    { when: "Before training", what: "Pre-workout or a coffee", why: "Optional energy for morning or tired sessions.", shop: "pre-workout", optional: true },
    { when: "Hot days and long sessions", what: "Electrolytes", why: "Replace the salts you sweat out, without sugary drinks.", shop: "hydration" },
  ],
  endurance: [
    { when: "During sessions over an hour", what: "Electrolytes and energy gels", why: "Salts and quick carbs for long or hot sessions; gels with a few sips of water.", shop: "hydration" },
    { when: "After training", what: "Whey protein, 20–30 g, with a meal or carbs", why: "Helps recovery between sessions.", shop: "protein" },
    { when: "Every day", what: "Creatine monohydrate, 3–5 g", why: "Useful for sprint, team and strength work; optional for pure long-distance.", shop: "creatine", optional: true },
    { when: "Before hard sessions", what: "Caffeine (pre-workout or coffee)", why: "Can make hard efforts feel easier. Test it in training, never first on race day.", shop: "pre-workout", optional: true },
  ],
  fit: [
    { when: "When your meals are low in protein", what: "Whey or vegan protein", why: "Most active adults do well with about 1.2–1.6 g of protein per kg a day.", shop: "protein" },
    { when: "Hot days and sweaty sessions", what: "Electrolytes", why: "Better than sugary sports drinks for everyday training.", shop: "hydration" },
    { when: "Every day", what: "Creatine monohydrate, 3–5 g", why: "Safe and well studied for healthy adults who lift or do sport.", shop: "creatine", optional: true },
    { when: "Snack", what: "Protein bar", why: "Handy on busy days.", shop: "protein-snacks", optional: true },
  ],
};

export function FitnessPlanner({ picks }: { picks: Record<string, Pick[]> }) {
  const t = useT();
  const [goal, setGoal] = useState<Goal>("muscle");
  const [days, setDays] = useState<Days>(3);
  // Opening /fitness/#supplements or #workout scrolls to that part; ?goal=lean&days=4 opens that plan.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const g = q.get("goal"), d = Number(q.get("days"));
    if (g && GOALS.some((x) => x.id === g)) setGoal(g as Goal);
    if (d === 3 || d === 4 || d === 5) setDays(d);
    const h = window.location.hash.slice(1); if (h) document.getElementById(h)?.scrollIntoView();
  }, []);
  // The plan as shown, to save, send, share or download as a workbook.
  const toPlan = (): Plan => ({
    kind: "workout",
    title: `${t(GOALS.find((x) => x.id === goal)!.label)} · ${days} ${t("days a week")}`,
    intro: t("Warm up 5–10 minutes first. Rest 1–2 minutes between sets (2–3 for heavy lifts). When every set feels easy, add a little weight or one more rep next week."),
    source: `/fitness/?goal=${goal}&days=${days}`,
    sections: [
      ...PLANS[goal][days].map((d, i) => ({ title: t(d.title), tag: t(WEEK[days][i]), note: d.note ? t(d.note) : undefined, items: d.items.map(([n, dose]) => ({ name: t(n), detail: dose, anim: exerciseAnim(n) })) })),
      { title: t("Supplement routine"), items: SUPPS[goal].map((x, i) => ({ x, i })).filter(({ x, i }) => !x.optional || pickIdx(i) >= 0).map(({ x, i }) => { const p = chosen[i]; return { name: t(x.what), when: t(x.when), detail: t(x.why), anim: howToAnim(x.what), optional: x.optional, product: p ? { name: p.name, brand: p.brand, slug: p.slug } : undefined }; }) },
    ],
  });
  const plan = PLANS[goal][days];
  // The sports nutrition routine the shopper builds: one product per step (essentials picked, optional ones off).
  const { add, addMany } = useShop();
  const [choice, setChoice] = useState<Record<string, number>>({});
  const pickIdx = (i: number) => choice[`${goal}-${i}`] ?? (SUPPS[goal][i].optional ? -1 : 0);
  const setPick = (i: number, k: number) => setChoice((c) => ({ ...c, [`${goal}-${i}`]: k }));
  const chosen = SUPPS[goal].map((x, i) => (x.shop && pickIdx(i) >= 0 ? picks[x.shop]?.[pickIdx(i)] : undefined));
  const inRoutine = chosen.filter((p): p is Pick => !!p);
  const routineTotal = inRoutine.reduce((n, p) => n + p.price, 0);
  return (
    <div className="container-x pb-16 pt-4">
      <nav className="mb-3 text-sm text-muted"><Link href="/">{t("Home")}</Link> / <Link href="/collections/sports-nutrition/">{t("Sports Nutrition")}</Link> / {t("Workout & supplement routine")}</nav>
      <h1 className="font-display text-3xl font-bold md:text-4xl">{t("Your workout & supplement routine")}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t("Pick your goal and how many days a week you can train. You get a simple weekly workout plan and when to take which supplement, with products in stock.")}</p>

      <div className="mt-6 grid gap-4 rounded-2xl border border-line bg-white p-4 md:grid-cols-[2fr_1fr]">
        <div>
          <p className="mb-2 text-sm font-semibold">{t("Your goal")}</p>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {GOALS.map((g) => (
              <button key={g.id} type="button" onClick={() => setGoal(g.id)} aria-pressed={goal === g.id} className={`rounded-xl border px-3 py-2.5 text-left ${goal === g.id ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>
                <b className="block text-sm">{t(g.label)}</b><span className={`text-xs ${goal === g.id ? "text-white/70" : "text-muted"}`}>{t(g.hint)}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">{t("Days a week")}</p>
          <div className="flex gap-2">
            {([3, 4, 5] as Days[]).map((d) => (
              <button key={d} type="button" onClick={() => setDays(d)} aria-pressed={days === d} className={`min-h-[52px] flex-1 rounded-xl border text-lg font-bold ${days === d ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>{d}</button>
            ))}
          </div>
        </div>
      </div>

      <section id="workout" className="mt-10 scroll-mt-28">
        <h2 className="font-display text-2xl font-bold">{t("Workout routine")}</h2>
        <p className="mt-1 text-sm text-muted">{t("Warm up 5–10 minutes first. Rest 1–2 minutes between sets (2–3 for heavy lifts). When every set feels easy, add a little weight or one more rep next week.")}</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {plan.map((d, i) => (
            <div key={i} className="rounded-2xl border border-line bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-500">{t(WEEK[days][i])}</p>
              <h3 className="text-lg font-bold">{t(d.title)}</h3>
              {d.note && <p className="mt-1 text-xs text-muted">{t(d.note)}</p>}
              <ul className="mt-3 divide-y divide-line text-sm">
                {d.items.map(([n, dose]) => (
                  <li key={n} className="flex items-center gap-3 py-1.5">
                    <ExerciseAnim move={exerciseAnim(n)} size={52} label={t(n)} />
                    <span className="min-w-0 flex-1">{t(n)}</span><b className="shrink-0 tabular-nums">{dose}</b>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">{t("Other days: rest, walk or stretch. Aim for 7–9 hours of sleep: that is when your body recovers.")}</p>
      </section>

      <section id="supplements" className="mt-12 scroll-mt-28">
        <h2 className="font-display text-2xl font-bold">{t("Supplement routine")}</h2>
        <p className="mt-1 text-sm text-muted">{t("Food comes first; supplements fill the gaps. Start with the essentials; the optional ones are extras.")}</p>
        <p className="mt-2 text-sm font-medium">{t("Build your routine: choose a product for each step, then add them to your bag one by one or all together.")}</p>
        <ol className="mt-4 grid gap-3">
          {SUPPS[goal].map((s, i) => (
            <li key={i} className={`rounded-2xl border bg-white p-4 ${pickIdx(i) >= 0 ? "border-ink" : "border-line"}`}>
              <div className="flex items-start gap-3">
                <HowToAnim use={howToAnim(s.what)} size={64} label={t(s.what)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="rounded-full bg-[#e8f1ec] px-2.5 py-0.5 text-xs font-semibold text-[#2f6f57]">{t(s.when)}</span>
                    <b>{t(s.what)}</b>
                    {s.optional && <span className="text-xs text-muted">({t("optional")})</span>}
                  </div>
                  <p className="mt-1 text-sm text-muted">{t(s.why)}</p>
                </div>
              </div>
              {s.shop && (picks[s.shop]?.length ?? 0) > 0 && (
                <>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    {pickIdx(i) >= 0
                      ? <><span className="rounded-full bg-ink px-2.5 py-1 font-semibold text-white">✓ {t("In my routine")}</span>{s.optional && <button onClick={() => setPick(i, -1)} className="font-semibold underline underline-offset-2">{t("Remove")}</button>}</>
                      : <button onClick={() => setPick(i, 0)} className="rounded-full border border-ink px-3 py-1 font-semibold">+ {t("Add this step to my routine")}</button>}
                  </div>
                  <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                    {picks[s.shop].map((p, k) => {
                      const on = pickIdx(i) === k;
                      return (
                        <div key={p.slug} className={`flex w-[16rem] shrink-0 flex-col rounded-xl border p-2 ${on ? "border-ink ring-1 ring-ink" : "border-line"}`}>
                          <Link href={`/products/${p.slug}/`} className="flex items-center gap-3">
                            {p.image ? <img src={p.image} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-white object-contain" loading="lazy" /> : <span className="h-14 w-14 shrink-0 rounded-lg bg-brand-50" />}
                            <span className="min-w-0 text-xs">
                              <span className="block text-muted">{p.brand}</span>
                              <span className="line-clamp-2 font-semibold">{p.name}</span>
                              <span className="font-bold">{p.options > 1 ? `${t("From")} ` : ""}{money(p.price)}</span>
                            </span>
                          </Link>
                          <div className="mt-2 flex gap-1.5">
                            <button onClick={() => setPick(i, on && s.optional ? -1 : k)} aria-pressed={on} className={`min-h-[36px] flex-1 rounded-full border text-xs font-semibold ${on ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>{on ? `✓ ${t("Chosen")}` : t("Choose")}</button>
                            {p.options > 1
                              ? <Link href={`/products/${p.slug}/`} className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{t("Pick flavour/size")}</Link>
                              : <button onClick={() => p.card && add(p.card)} className="min-h-[36px] flex-1 rounded-full bg-brand-600 text-xs font-semibold text-white">{t("Add to bag")}</button>}
                          </div>
                        </div>
                      );
                    })}
                    <Link href={`/collections/sports-nutrition/${s.shop}/`} className="flex shrink-0 items-center rounded-xl border border-dashed border-line px-4 text-xs font-semibold">{t("See all")} →</Link>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
        {inRoutine.length > 0 && (
          <div className="sticky bottom-20 z-10 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink p-4 text-white shadow-xl md:bottom-4 md:me-64">
            <p className="text-sm"><span className="opacity-70">{t("My sports nutrition routine")}: {inRoutine.length} {t("products")} · </span><b className="text-lg">{money(routineTotal)}</b></p>
            <button onClick={() => addMany(inRoutine.map((p) => p.card).filter((c): c is CardItem => !!c))} className="min-h-[44px] rounded-full bg-brand-500 px-5 text-sm font-semibold hover:bg-brand-600">{t("Add my routine to bag")}</button>
          </div>
        )}
      </section>

      <PlanTools plan={toPlan} className="mt-10" />

      <div className="mt-10 rounded-2xl bg-brand-50 p-4 text-sm">
        <b>{t("Good to know")}</b>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-muted">
          <li>{t("This is general guidance for healthy adults, not medical advice.")}</li>
          <li>{t("Check with your doctor before starting a new training plan or supplements if you have a heart, kidney or blood pressure condition, are pregnant or breastfeeding, are under 18, or take regular medication.")}</li>
          <li>{t("Stop and get help if you feel chest pain, dizziness or unusual shortness of breath while training.")}</li>
          <li>{t("Questions? Our pharmacist answers for free on WhatsApp.")}</li>
        </ul>
        <Link href="/collections/sports-nutrition/" className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-ink px-5 font-semibold text-white">{t("Shop sports nutrition")}</Link>
      </div>
    </div>
  );
}
