"use client";

import { useState } from "react";

/** After delivery: rate each seller of the order once (1–5 stars, optional comment). */
export function RateSellers({ orderId, t, sellers }: { orderId: string; t: string; sellers: { id: string; name: string; delivered: boolean; stars: number }[] }) {
  const [done, setDone] = useState<Record<string, number>>(Object.fromEntries(sellers.filter((s) => s.stars).map((s) => [s.id, s.stars])));
  const [pick, setPick] = useState<Record<string, number>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const send = async (id: string) => {
    setErr("");
    const r = await fetch("/api/market/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "rate", orderId, t, sellerId: id, stars: pick[id], ...(note[id]?.trim() ? { comment: note[id].trim() } : {}) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error ?? "Could not send");
    setDone({ ...done, [id]: pick[id] });
  };
  return (
    <div className="mt-5 rounded-xl border border-line p-4 text-sm">
      <p className="font-semibold">How did your sellers do?</p>
      <p className="text-xs text-muted">Rate the packing, the product&apos;s condition and dates. Ratings show on the seller&apos;s page.</p>
      <ul className="mt-2 divide-y divide-line">
        {sellers.filter((s) => s.delivered).map((s) => (
          <li key={s.id} className="py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 font-medium">{s.name}</span>
              {done[s.id] ? <span className="text-[#c45500]">{"★".repeat(done[s.id])}{"☆".repeat(5 - done[s.id])} <span className="text-xs text-muted">thank you</span></span> : (
                <span className="flex">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setPick({ ...pick, [s.id]: n })} aria-label={`${n} stars`} className={`text-xl ${n <= (pick[s.id] ?? 0) ? "text-[#c45500]" : "text-line"}`}>★</button>)}</span>
              )}
            </div>
            {!done[s.id] && pick[s.id] > 0 && (
              <div className="mt-2 flex gap-2"><input value={note[s.id] ?? ""} onChange={(e) => setNote({ ...note, [s.id]: e.target.value })} maxLength={500} placeholder="A word about this seller (optional)" className="min-w-0 flex-1 rounded-lg border border-line px-3 py-1.5" /><button onClick={() => send(s.id)} className="rounded-lg bg-ink px-3 font-semibold text-white">Send</button></div>
            )}
          </li>
        ))}
      </ul>
      {err && <p className="mt-1 text-xs text-[#b42318]">{err}</p>}
    </div>
  );
}
