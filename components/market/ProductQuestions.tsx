"use client";

import { useState } from "react";

type QA = { id: string; q: string; at: string; answers: { byName: string; a: string; at: string }[] };

/** Questions about the product, answered by its sellers (or SuperYou). A question shows once it has an answer. */
export function ProductQuestions({ productIds, initial }: { productIds: string[]; initial: QA[] }) {
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const shown = all ? initial : initial.slice(0, 4);
  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg("");
    const r = await fetch("/api/market/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "ask", productId: productIds[0], q, ...(name.trim() ? { name: name.trim() } : {}) }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg(j.error ?? "Could not send");
    setQ(""); setMsg("Thanks. The sellers of this product will answer, and it will show here.");
  };
  return (
    <section id="questions" className="container-x mt-10 max-w-3xl">
      <h2 className="text-xl font-semibold">Questions &amp; answers</h2>
      <p className="text-sm text-muted">Answered by the sellers of this product. For your order, use the order page.</p>
      {shown.length > 0 && (
        <ul className="mt-4 space-y-4">
          {shown.map((x) => (
            <li key={x.id} className="text-sm">
              <p><b>Q:</b> {x.q}</p>
              {x.answers.map((a, i) => <p key={i} className="mt-1 pl-5 text-muted"><b className="text-ink">A:</b> {a.a} <span className="text-xs">· {a.byName}, {new Date(a.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></p>)}
            </li>
          ))}
        </ul>
      )}
      {initial.length > 4 && !all && <button onClick={() => setAll(true)} className="mt-3 text-sm font-semibold text-brand-700 underline">See all {initial.length} questions</button>}
      <form onSubmit={ask} className="mt-4 flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} minLength={8} maxLength={400} required placeholder="Ask about size, ingredients, dates, use…" className="min-w-0 flex-[3] rounded-lg border border-line px-3 py-2 text-sm" />
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="First name (optional)" className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm" />
        <button disabled={busy} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Ask</button>
      </form>
      {msg && <p className="mt-2 text-sm">{msg}</p>}
      <p className="mt-1 text-xs text-muted">Sellers answer about the product; they can&apos;t give medical advice. Please leave out phone numbers and links.</p>
    </section>
  );
}
