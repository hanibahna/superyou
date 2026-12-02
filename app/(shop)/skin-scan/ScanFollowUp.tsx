"use client";

// SuperScan follow-up: after the results, the customer tells us what they use now and what they hope
// for; the routine is rebuilt around it (keeps what suits them, flags clashes). No photo is sent again.

import { useState } from "react";
import { useT } from "@/lib/site-context";
import type { CardItem } from "@/lib/listing";

type Analysis = { skinType?: string; concerns: string[]; sensitive: boolean; observations: string[]; zones?: { zone: string; note: string }[]; redFlags?: string[] };
export type Refined = {
  ai: boolean; summary: string; notes: string[]; actives: string[];
  steps: { id: string; name: string; time: string; tip: string; picks: CardItem[]; why?: string; skipped?: boolean; keep?: boolean }[];
  keep: { note: string; product: { slug: string; name: string; brand: string } | null }[]; avoid: string[];
};

const BUDGETS = [["any", "Any budget"], ["low", "Under $20"], ["mid", "$15–45"], ["high", "$35 and up"]] as const;
const HOPES = ["Clearer skin, fewer breakouts", "Even tone, fade dark marks", "More hydration and glow", "Smoother lines, firmer skin", "Calmer, less red skin", "A simple 3-step routine"];

export function ScanFollowUp({ analysis, onResult }: { analysis: Analysis; onResult: (r: Refined) => void }) {
  const tx = useT();
  const [using, setUsing] = useState("");
  const [hopes, setHopes] = useState("");
  const [budget, setBudget] = useState<(typeof BUDGETS)[number][0]>("any");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<Refined | null>(null);
  const send = async () => {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/skin-scan/refine/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ analysis: { skinType: analysis.skinType ?? "", concerns: analysis.concerns, sensitive: analysis.sensitive, observations: analysis.observations, zones: analysis.zones ?? [], redFlags: analysis.redFlags ?? [] }, using, hopes, budget }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error === "not_configured" ? tx("This needs the AI to be switched on.") : d.error || tx("Something went wrong, please try again."));
      setDone(d as Refined);
      onResult(d as Refined);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="mt-6 rounded-2xl border-2 border-brand-200 bg-white p-5">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-700">{tx("Make it yours")}</p>
      <p className="mt-1 text-lg font-semibold">{tx("Tell us about your routine for a sharper match")}</p>
      <label className="mt-4 block text-sm font-semibold">{tx("What do you use on your skin now?")}
        <textarea value={using} onChange={(e) => setUsing(e.target.value)} maxLength={800} rows={3} placeholder={tx("e.g. CeraVe foaming cleanser, The Ordinary niacinamide, a Vichy SPF 50… and anything that didn't suit you")} className="mt-1 w-full rounded-xl border border-line p-3 text-sm font-normal" />
      </label>
      <label className="mt-3 block text-sm font-semibold">{tx("What do you hope to achieve?")}
        <textarea value={hopes} onChange={(e) => setHopes(e.target.value)} maxLength={600} rows={2} placeholder={tx("e.g. fade the marks on my cheeks before my wedding in June, less shine by midday")} className="mt-1 w-full rounded-xl border border-line p-3 text-sm font-normal" />
      </label>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {HOPES.map((h) => <button key={h} type="button" onClick={() => setHopes((x) => (x.includes(tx(h)) ? x : `${x}${x.trim() ? ", " : ""}${tx(h)}`))} className="rounded-full border border-line px-3 py-1 text-xs hover:border-brand-500">+ {tx(h)}</button>)}
      </div>
      <p className="mt-3 text-sm font-semibold">{tx("Budget per product")}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {BUDGETS.map(([k, l]) => <button key={k} type="button" onClick={() => setBudget(k)} className={`rounded-full px-3 py-1 text-xs ${budget === k ? "bg-ink text-white" : "border border-line"}`}>{tx(l)}</button>)}
      </div>
      <button onClick={send} disabled={busy || (!using.trim() && !hopes.trim())} className="tap mt-4 w-full rounded-full bg-ink px-5 text-sm font-semibold text-white disabled:opacity-40">{busy ? tx("Rebuilding your routine…") : tx("Update my routine")}</button>
      {err && <p className="mt-2 text-sm text-sale">{err}</p>}
      {done && (
        <div className="mt-4 space-y-2 text-sm" aria-live="polite">
          <p className="font-semibold text-green-700">✓ {tx("Your routine below is updated.")}</p>
          {done.keep.length > 0 && (
            <ul className="space-y-1">{done.keep.map((k, i) => <li key={i} className="rounded-xl bg-[#f6f1f3] px-3 py-2">{k.product && <b>{k.product.brand} {k.product.name}: </b>}{k.note}</li>)}</ul>
          )}
          {done.avoid.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2"><p className="font-semibold">{tx("Watch out")}</p><ul className="list-disc ps-5">{done.avoid.map((a) => <li key={a}>{a}</li>)}</ul></div>
          )}
        </div>
      )}
      <p className="mt-3 text-xs text-muted">{tx("Cosmetic guidance, not a diagnosis. Your photo isn't sent again.")}</p>
    </div>
  );
}
