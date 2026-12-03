"use client";

// SuperScan follow-up wizard: after the results, optional one-at-a-time questions a dermatologist would ask
// (what you hope to achieve, how your skin feels and reacts, what you use, timeline, routine size, budget).
// Every question can be skipped. The routine is rebuilt around the answers; no photo is sent again,
// and the answers aren't stored.

import { useState } from "react";
import { useT } from "@/lib/site-context";
import type { CardItem } from "@/lib/listing";

type Analysis = {
  skinType?: string; concerns: string[]; sensitive: boolean; observations: string[]; zones?: { zone: string; note: string }[]; redFlags?: string[];
  findings?: { issue: string; severity: "mild" | "moderate" | "marked"; zone?: string }[]; barrier?: "healthy" | "stressed"; priorities?: string[];
};
export type Refined = {
  ai: boolean; summary: string; notes: string[]; actives: string[]; phases: { when: string; what: string }[]; expect: string;
  steps: { id: string; name: string; time: string; tip: string; picks: CardItem[]; why?: string; skipped?: boolean; keep?: boolean }[];
  keep: { note: string; product: { slug: string; name: string; brand: string } | null }[]; avoid: string[];
};

type Opt = readonly [string, string, string?]; // value, label, hint
const GOALS: Opt[] = [["clear", "Clearer skin, fewer breakouts", "🫧"], ["tone", "Fade dark marks, even tone", "✨"], ["glow", "More hydration and glow", "💧"], ["lines", "Smoother lines, firmer skin", "🌿"], ["calm", "Calmer, less red skin", "🌸"], ["pores", "Less shine, smaller-looking pores", "🔍"], ["eyes", "Brighter, less puffy under-eyes", "👁️"], ["keep", "Keep healthy skin healthy", "🛡️"]];
const FEEL: Opt[] = [["tight", "Tight or dry", "Needs cream soon after washing"], ["comfortable", "Comfortable", "Rarely shiny or tight"], ["tzone", "Shiny on the T-zone", "Forehead, nose, chin; cheeks fine"], ["oily", "Shiny all over", "Blotting by lunchtime"]];
const REACTS: Opt[] = [["rarely", "Rarely", "Most products are fine"], ["sometimes", "Sometimes", "Some sting, redden or break me out"], ["often", "Often", "My skin reacts to a lot"]];
const USING: Opt[] = [["nothing", "Nothing, or just soap"], ["cleanser", "Face cleanser"], ["moisturiser", "Moisturiser"], ["spf", "Sunscreen"], ["vitc", "Vitamin C"], ["niacinamide", "Niacinamide"], ["acids", "Exfoliating acids (AHA / BHA)"], ["retinoid", "Retinol or retinoid"], ["rx", "Prescription cream or pills from a doctor"]];
const TIMELINE: Opt[] = [["event", "Within a month", "I have an event coming up"], ["months", "In 2–3 months", "Steady, visible progress"], ["long", "No rush", "Long-term care"]];
const LIFE: Opt[] = [["pregnant", "Pregnant, breastfeeding or trying"], ["sun", "Lots of time in the sun"], ["makeup", "Make-up most days"], ["fragrance-free", "I prefer fragrance-free"], ["gym", "I work out / sweat a lot"], ["screens", "Long screen hours, short nights"]];
const SIZE: Opt[] = [["minimal", "Minimal", "3 steps, 2 minutes"], ["balanced", "Balanced", "4–5 steps"], ["full", "Full", "Morning and evening"]];
const BUDGETS: Opt[] = [["any", "Any budget"], ["low", "Under $20"], ["mid", "$15–45"], ["high", "$35 and up"]];

type W = { goals: string[]; goalNote: string; feel: string; reacts: string; using: string[]; products: string; timeline: string; life: string[]; size: string; budget: string };
const EMPTY: W = { goals: [], goalNote: "", feel: "", reacts: "", using: [], products: "", timeline: "", life: [], size: "", budget: "any" };
const QUESTIONS = ["goals", "feel", "reacts", "using", "timeline", "life", "size"] as const;

export function ScanFollowUp({ analysis, onResult }: { analysis: Analysis; onResult: (r: Refined) => void }) {
  const tx = useT();
  const [q, setQ] = useState(-1); // -1 = intro, 0..n-1 = questions
  const [w, setW] = useState<W>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<Refined | null>(null);
  const set = (patch: Partial<W>) => setW((x) => ({ ...x, ...patch }));
  const last = QUESTIONS.length - 1;
  const next = () => setQ((n) => Math.min(last, n + 1));
  const pick1 = (k: keyof W, v: string) => { set({ [k]: w[k] === v ? "" : v } as Partial<W>); if (w[k] !== v && q < last) setTimeout(next, 220); };
  const toggle = (k: "goals" | "using" | "life", v: string, max = 9) => {
    const cur = w[k];
    if (cur.includes(v)) return set({ [k]: cur.filter((x) => x !== v) } as Partial<W>);
    // "Nothing" and the rest don't go together.
    const base = k === "using" ? (v === "nothing" ? [] : cur.filter((x) => x !== "nothing")) : cur;
    if (base.length >= max) return;
    set({ [k]: [...base, v] } as Partial<W>);
  };
  const answered = w.goals.length + (w.goalNote.trim() ? 1 : 0) + (w.feel ? 1 : 0) + (w.reacts ? 1 : 0) + w.using.length + (w.products.trim() ? 1 : 0) + (w.timeline ? 1 : 0) + w.life.length + (w.size ? 1 : 0) + (w.budget !== "any" ? 1 : 0);

  const send = async (): Promise<boolean> => {
    setBusy(true); setErr("");
    let ok = false;
    try {
      const r = await fetch("/api/skin-scan/refine/", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysis: { skinType: analysis.skinType ?? "", concerns: analysis.concerns, sensitive: analysis.sensitive, observations: analysis.observations, zones: analysis.zones ?? [], redFlags: analysis.redFlags ?? [], findings: analysis.findings ?? [], barrier: analysis.barrier, priorities: analysis.priorities ?? [] },
          budget: w.budget,
          wizard: { goals: w.goals, goalNote: w.goalNote, feel: w.feel, reacts: w.reacts, using: w.using, products: w.products, timeline: w.timeline, life: w.life, size: w.size },
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error === "not_configured" ? tx("This needs the AI to be switched on.") : d.error || tx("Something went wrong, please try again."));
      setDone(d as Refined);
      onResult(d as Refined);
      ok = true;
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
    return ok;
  };

  const Chip = ({ on, onClick, children, hint }: { on: boolean; onClick: () => void; children: React.ReactNode; hint?: string }) => (
    <button type="button" onClick={onClick} aria-pressed={on} className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-start transition ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-brand-500"}`}>
      <span className="flex-1"><span className="block text-sm font-semibold">{children}</span>{hint && <span className={`block text-xs ${on ? "text-white/75" : "text-muted"}`}>{hint}</span>}</span>
      <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 text-[11px] ${on ? "border-white bg-white text-ink" : "border-line"}`}>{on ? "✓" : ""}</span>
    </button>
  );
  const Title = ({ children, sub }: { children: React.ReactNode; sub?: string }) => (<><p className="text-lg font-semibold leading-snug">{children}</p>{sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}</>);

  // Intro: one card, optional.
  if (q === -1 && !done)
    return (
      <div className="mt-6 rounded-2xl border-2 border-brand-200 bg-white p-5">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-700">{tx("Make it yours · optional")}</p>
        <p className="mt-1 text-lg font-semibold">{tx("What do you hope to achieve?")}</p>
        <p className="mt-1 text-sm text-muted">{tx("A photo shows a lot, but not how your skin feels, how it reacts or what you want from it. Answer a few quick questions, like at a dermatologist, and we'll sharpen your plan. Skip any you like.")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => setQ(0)} className="tap rounded-full bg-ink px-6 text-sm font-semibold text-white">{tx("Start · about 1 minute")}</button>
        </div>
      </div>
    );

  if (done && q === -1)
    return (
      <div className="mt-6 rounded-2xl border-2 border-green-200 bg-white p-5" aria-live="polite">
        <p className="font-semibold text-green-700">✓ {tx("Your plan below is updated with your answers.")}</p>
        {done.keep.length > 0 && <ul className="mt-3 space-y-1 text-sm">{done.keep.map((k, i) => <li key={i} className="rounded-xl bg-[#f6f1f3] px-3 py-2">{k.product && <b>{k.product.brand} {k.product.name}: </b>}{k.note}</li>)}</ul>}
        {done.avoid.length > 0 && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm"><p className="font-semibold">{tx("Watch out")}</p><ul className="list-disc ps-5">{done.avoid.map((a) => <li key={a}>{a}</li>)}</ul></div>}
        <button onClick={() => setQ(0)} className="mt-3 text-sm font-semibold underline">{tx("Change my answers")}</button>
      </div>
    );

  const key = QUESTIONS[q];
  return (
    <div className="mt-6 rounded-2xl border-2 border-brand-200 bg-white p-5">
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${((q + 1) / QUESTIONS.length) * 100}%` }} /></div>
        <span className="text-xs tabular-nums text-muted">{q + 1}/{QUESTIONS.length}</span>
      </div>
      <div className="mt-4 min-h-[260px]">
        {key === "goals" && (<>
          <Title sub={tx("Pick up to 3, most important first.")}>{tx("What do you hope to achieve?")}</Title>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {GOALS.map(([v, l, icon]) => {
              const n = w.goals.indexOf(v);
              return (
                <button key={v} type="button" onClick={() => toggle("goals", v, 3)} aria-pressed={n >= 0} className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-start text-sm font-semibold transition ${n >= 0 ? "border-ink bg-ink text-white" : "border-line hover:border-brand-500"}`}>
                  <span aria-hidden className="text-lg">{icon}</span><span className="flex-1">{tx(l)}</span>
                  {n >= 0 && <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-xs font-bold text-ink">{n + 1}</span>}
                </button>
              );
            })}
          </div>
          <textarea value={w.goalNote} onChange={(e) => set({ goalNote: e.target.value })} maxLength={300} rows={2} placeholder={tx("Anything specific? e.g. fade the marks on my cheeks before my wedding in June")} className="mt-3 w-full rounded-xl border border-line p-3 text-[16px] md:text-sm" />
        </>)}
        {key === "feel" && (<>
          <Title sub={tx("A photo can't feel tightness, so this helps a lot.")}>{tx("By midday, how does your skin feel?")}</Title>
          <div className="mt-3 grid gap-2">{FEEL.map(([v, l, h]) => <Chip key={v} on={w.feel === v} onClick={() => pick1("feel", v)} hint={h && tx(h)}>{tx(l)}</Chip>)}</div>
        </>)}
        {key === "reacts" && (<>
          <Title>{tx("How does your skin react to new products?")}</Title>
          <div className="mt-3 grid gap-2">{REACTS.map(([v, l, h]) => <Chip key={v} on={w.reacts === v} onClick={() => pick1("reacts", v)} hint={h && tx(h)}>{tx(l)}</Chip>)}</div>
        </>)}
        {key === "using" && (<>
          <Title sub={tx("Tick all you use now. We'll keep what suits you and avoid clashes.")}>{tx("What's in your routine today?")}</Title>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {USING.map(([v, l]) => <button key={v} type="button" onClick={() => toggle("using", v)} aria-pressed={w.using.includes(v)} className={`rounded-full border px-3 py-1.5 text-sm ${w.using.includes(v) ? "border-ink bg-ink text-white" : "border-line hover:border-brand-500"}`}>{w.using.includes(v) ? "✓ " : ""}{tx(l)}</button>)}
          </div>
          <textarea value={w.products} onChange={(e) => set({ products: e.target.value })} maxLength={500} rows={2} placeholder={tx("Product names, if you know them (optional): e.g. CeraVe foaming cleanser, La Roche-Posay Anthelios… and anything that didn't suit you")} className="mt-3 w-full rounded-xl border border-line p-3 text-[16px] md:text-sm" />
        </>)}
        {key === "timeline" && (<>
          <Title>{tx("When would you like to see a difference?")}</Title>
          <div className="mt-3 grid gap-2">{TIMELINE.map(([v, l, h]) => <Chip key={v} on={w.timeline === v} onClick={() => pick1("timeline", v)} hint={h && tx(h)}>{tx(l)}</Chip>)}</div>
        </>)}
        {key === "life" && (<>
          <Title sub={tx("Optional. Used only for this plan, not saved.")}>{tx("Do any of these apply to you?")}</Title>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">{LIFE.map(([v, l]) => <Chip key={v} on={w.life.includes(v)} onClick={() => toggle("life", v)}>{tx(l)}</Chip>)}</div>
        </>)}
        {key === "size" && (<>
          <Title>{tx("How much time do you want to spend?")}</Title>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">{SIZE.map(([v, l, h]) => <Chip key={v} on={w.size === v} onClick={() => set({ size: w.size === v ? "" : v })} hint={h && tx(h)}>{tx(l)}</Chip>)}</div>
          <p className="mt-4 text-sm font-semibold">{tx("Budget per product")}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{BUDGETS.map(([v, l]) => <button key={v} type="button" onClick={() => set({ budget: v })} className={`rounded-full px-3 py-1.5 text-sm ${w.budget === v ? "bg-ink text-white" : "border border-line"}`}>{tx(l)}</button>)}</div>
        </>)}
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button type="button" onClick={() => setQ((n) => n - 1)} className="rounded-full px-3 py-2 text-sm font-semibold text-muted hover:text-ink">← {tx("Back")}</button>
        <span className="flex-1" />
        {q < last ? (
          <button type="button" onClick={next} className="tap rounded-full bg-ink px-6 text-sm font-semibold text-white">{tx(answeredOn(key, w) ? "Next" : "Skip")} →</button>
        ) : (
          <button type="button" onClick={async () => { if (await send()) setQ(-1); }} disabled={busy || !answered} className="tap rounded-full bg-ink px-6 text-sm font-semibold text-white disabled:opacity-40">{busy ? tx("Building your plan…") : tx("Build my plan")}</button>
        )}
      </div>
      {q === last && !answered && <p className="mt-2 text-end text-xs text-muted">{tx("Answer at least one question to update your plan.")}</p>}
      {err && <p className="mt-2 text-sm text-sale">{err}</p>}
      <p className="mt-3 text-xs text-muted">{tx("Cosmetic guidance, not a diagnosis. Your photo isn't sent again and your answers aren't stored.")}</p>
    </div>
  );
}

function answeredOn(k: (typeof QUESTIONS)[number], w: W) {
  if (k === "goals") return w.goals.length > 0 || !!w.goalNote.trim();
  if (k === "using") return w.using.length > 0 || !!w.products.trim();
  if (k === "life") return w.life.length > 0;
  return !!w[k];
}
