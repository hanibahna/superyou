"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// "Ask AI" bar at the top of every admin page. The assistant says what it understood, lists the steps
// and each change (now → new), and saves only when you press Proceed. The last 3 AI changes can be undone.

type Change = { doc: string; docTitle: string; label: string; from: string; to: string };
type Plan = { understood: string; steps: string[]; changes: Change[]; question?: string; answer?: string; planId?: string };
type UndoItem = { id: string; at: string; who: string; summary: string; docs: string[] };
type Turn = { role: "user" | "assistant"; text: string };

export function AdminAssistant() {
  const path = usePathname() ?? "/admin/";
  const [scope, setScope] = useState<"page" | "all">("page");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"" | "plan" | "apply" | "undo">("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [undo, setUndo] = useState<UndoItem[]>([]);
  const [showUndo, setShowUndo] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState<string[] | null>(null);

  useEffect(() => { fetch("/api/admin/assistant/").then((r) => r.json()).then((d) => setUndo(d.undo ?? [])).catch(() => {}); }, []);
  useEffect(() => { setPlan(null); setHistory([]); setErr(""); setDone(""); }, [path]);
  // Done message survives the reload that shows the new settings.
  useEffect(() => { try { const d = sessionStorage.getItem("ai-done"); if (d) { setDone(d); sessionStorage.removeItem("ai-done"); } } catch {} }, []);

  const call = async (body: unknown) => {
    const r = await fetch("/api/admin/assistant/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : { error: "Network error" };
    if (!r?.ok) throw new Error(d.error ?? "Something went wrong");
    return d;
  };

  const ask = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const msg = text.trim();
    if (msg.length < 2 || busy) return;
    setBusy("plan"); setErr(""); setDone("");
    try {
      const p = (await call({ action: "plan", message: msg, path, scope, history })) as Plan;
      setPlan(p);
      const reply = [p.understood, p.question, p.answer, p.changes.length ? `Proposed ${p.changes.length} change(s): ${p.changes.map((c) => `${c.label}: ${c.from} → ${c.to}`).join("; ")}` : ""].filter(Boolean).join("\n");
      setHistory((h) => [...h, { role: "user" as const, text: msg }, { role: "assistant" as const, text: reply }].slice(-12));
      setText("");
    } catch (e) { setErr((e as Error).message); }
    setBusy("");
  };

  const proceed = async () => {
    if (!plan?.planId) return;
    setBusy("apply"); setErr("");
    try {
      const d = await call({ action: "apply", planId: plan.planId });
      try { sessionStorage.setItem("ai-done", `Saved ✓ ${plan.changes.length} change(s) in ${d.docs.join(", ")}. You can undo it below.`); } catch {}
      location.reload(); // the page's editor must show the new values (an old copy saved later would undo them)
    } catch (e) { setErr((e as Error).message); setBusy(""); }
  };

  const doUndo = async (force = false) => {
    setBusy("undo"); setErr("");
    try {
      const d = await call({ action: "undo", force });
      if (d.needsConfirm) { setConfirmUndo(d.edited); setBusy(""); return; }
      try { sessionStorage.setItem("ai-done", `Undone ✓ ${d.undone}`); } catch {}
      location.reload();
    } catch (e) { setErr((e as Error).message); setBusy(""); }
  };

  return (
    <div className="mb-6 rounded-xl border border-[#e2d5f0] bg-gradient-to-r from-[#faf6ff] to-white p-3 shadow-sm print:hidden">
      <form onSubmit={ask} className="flex flex-wrap items-center gap-2">
        <span className="text-lg" aria-hidden>✨</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={history.length ? "Reply or ask for something else…" : scope === "page" ? "Ask AI to change this page's settings, e.g. “free delivery from $35”" : "Ask AI to change any settings in the admin…"}
          className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-[#8b5cf6]"
        />
        <div className="flex rounded-lg border border-line bg-white p-0.5 text-xs">
          {(["page", "all"] as const).map((s) => (
            <button key={s} type="button" onClick={() => setScope(s)} className={`rounded-md px-2.5 py-1.5 ${scope === s ? "bg-[#8b5cf6] font-semibold text-white" : "text-muted"}`}>{s === "page" ? "This page" : "Whole admin"}</button>
          ))}
        </div>
        <button disabled={!!busy || text.trim().length < 2} className="rounded-lg bg-[#6d28d9] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === "plan" ? "Thinking…" : "Ask"}</button>
        {undo.length > 0 && (
          <button type="button" onClick={() => setShowUndo(!showUndo)} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">↶ Undo ({undo.length})</button>
        )}
      </form>

      {err && <p className="mt-2 text-sm text-sale">{err}</p>}
      {done && <p className="mt-2 text-sm font-semibold text-brand-600">{done}</p>}

      {showUndo && undo.length > 0 && (
        <div className="mt-3 rounded-lg border border-line bg-white p-3 text-sm">
          <p className="mb-2 font-semibold">Last AI changes (newest first, up to 3)</p>
          <ol className="space-y-1.5">
            {undo.map((u, i) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2">
                <span><b>{i + 1}.</b> {u.summary} <span className="text-xs text-muted">· {u.docs.join(", ")} · {u.who} · {new Date(u.at).toLocaleString()}</span></span>
                {i === 0 && <button onClick={() => doUndo(false)} disabled={!!busy} className="rounded-full border border-ink px-3 py-1 text-xs font-semibold">{busy === "undo" ? "Undoing…" : "Undo this"}</button>}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted">Undo goes back one step at a time: undo the newest, then the next one appears on top.</p>
          {confirmUndo && (
            <div className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
              {confirmUndo.join(", ")} changed by hand after this AI change. Undoing restores everything there to how it was before the AI change, so those later edits would be lost too.
              <div className="mt-2 flex gap-2"><button onClick={() => doUndo(true)} className="rounded-full bg-amber-700 px-3 py-1 font-semibold text-white">Undo anyway</button><button onClick={() => setConfirmUndo(null)} className="rounded-full border border-amber-700 px-3 py-1">Keep</button></div>
            </div>
          )}
        </div>
      )}

      {plan && (
        <div className="mt-3 rounded-lg border border-line bg-white p-4 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#6d28d9]">What I understood</p>
          <p className="mt-1">{plan.understood}</p>
          {plan.answer && <p className="mt-2 whitespace-pre-line">{plan.answer}</p>}
          {plan.question && <p className="mt-2 rounded-lg bg-[#faf6ff] p-2 font-medium">❓ {plan.question}</p>}
          {plan.steps.length > 0 && plan.changes.length > 0 && (
            <>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#6d28d9]">Steps</p>
              <ol className="mt-1 list-decimal space-y-0.5 ps-5">{plan.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            </>
          )}
          {plan.changes.length > 0 && (
            <>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#6d28d9]">Changes</p>
              <div className="mt-1 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead><tr className="border-b border-line text-muted"><th className="py-1.5 pe-3">Where</th><th className="py-1.5 pe-3">Setting</th><th className="py-1.5 pe-3">Now</th><th className="py-1.5">New</th></tr></thead>
                  <tbody>
                    {plan.changes.map((c, i) => (
                      <tr key={i} className="border-b border-line/60 align-top">
                        <td className="py-1.5 pe-3 text-muted">{c.docTitle}</td>
                        <td className="py-1.5 pe-3 font-medium">{c.label}</td>
                        <td className="max-w-[16rem] break-words py-1.5 pe-3 text-muted line-through decoration-sale/50">{c.from}</td>
                        <td className="max-w-[16rem] break-words py-1.5 font-semibold text-brand-700">{c.to}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 font-medium">Shall I go ahead?</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button onClick={proceed} disabled={!!busy} className="rounded-lg bg-brand-500 px-4 py-2 font-semibold text-white disabled:opacity-60">{busy === "apply" ? "Saving…" : "Proceed"}</button>
                <button onClick={() => setPlan(null)} disabled={!!busy} className="rounded-lg border border-line px-4 py-2">Cancel</button>
                <span className="self-center text-xs text-muted">Or type a correction above, e.g. “make it $30 instead”.</span>
              </div>
              <p className="mt-2 text-xs text-muted">Save any unsaved edits on this page first: the page reloads after the change.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
