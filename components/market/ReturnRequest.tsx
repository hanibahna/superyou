"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/format";

type Line = { productId: string; name: string; brand: string; unitPrice: number; qty: number; seller: string; rule: "unopened" | "sealed" | "none"; returnDays: number; warrantyMonths: number; changeDaysLeft: number; problemDaysLeft: number; fastDaysLeft: number };
type Info = { delivered: boolean; daysLeft: number | null; windowDays: number; lines: Line[]; status: string; reasons: { key: string; label: string }[]; requests: { id: string; at: string; status: string; reason: string; items: { name: string; qty: number }[]; estimate: number; amount?: number; decision?: string }[] };
const STATUS: Record<string, string> = { requested: "Received, we'll contact you to arrange pick-up", approved: "Approved, pick-up being arranged", collected: "Collected, being checked", refunded: "Refunded", rejected: "Not accepted" };
const read = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(f); });

/** Order page (marketplace copy): return items or report a problem (SuperYou Guarantee). */
export function ReturnRequest({ id, t }: { id: string; t: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("changed_mind");
  const [note, setNote] = useState("");
  const [via, setVia] = useState<"whish" | "credit" | "cash">("whish");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = () => fetch(`/api/returns/?id=${encodeURIComponent(id)}&t=${encodeURIComponent(t)}`).then((r) => (r.ok ? r.json() : null)).then(setInfo).catch(() => {});
  useEffect(() => { load(); }, [id, t]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!info || ["cancelled", "payment_failed", "awaiting_payment"].includes(info.status)) return null;
  const canReturn = info.delivered && (info.daysLeft ?? 0) > 0 && info.lines.length > 0;
  // A changed reason may make a picked line no longer eligible: it is dropped from the request.
  const canClaim = !info.delivered && ["shipped", "packed", "confirmed", "pending_cod", "paid"].includes(info.status);
  const reasons = info.reasons.filter((r) => (info.delivered ? r.key !== "not_received" : r.key === "not_received"));
  const submit = async () => {
    setErr("");
    const ok = (l: Line) => !info.delivered || (reason === "changed_mind" ? l.rule !== "none" && l.changeDaysLeft > 0 : (["damaged", "wrong"].includes(reason) ? l.fastDaysLeft : l.problemDaysLeft) > 0);
    const items = Object.entries(pick).filter(([id, q]) => q > 0 && info.lines.some((l) => l.productId === id && ok(l))).map(([productId, qty]) => ({ productId, qty }));
    if (!items.length) return setErr("Choose at least one item.");
    if (photo && photo.size > 1.5 * 1024 * 1024) return setErr("The photo must be under 1.5 MB.");
    setBusy(true);
    const r = await fetch("/api/returns/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, t, items, reason: info.delivered ? reason : "not_received", note, refundVia: via, ...(photo ? { photo: await read(photo) } : {}) }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr(j.error ?? "Something went wrong, please try again.");
    setOpen(false); setPick({}); setNote(""); setPhoto(null); load();
  };
  return (
    <div className="mt-6 rounded-2xl border border-line p-5 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">Returns &amp; problems</p>
        <Link href="/policies/returns/" className="text-xs text-brand-600 hover:underline">Returns policy</Link>
      </div>
      {info.requests.length > 0 && (
        <ul className="mt-2 space-y-2">
          {info.requests.map((r) => (
            <li key={r.id} className="rounded-xl bg-[#f7f7f7] p-3">
              <p><b>{r.id}</b> · {r.reason}</p>
              <p className="text-xs text-muted">{r.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
              <p className="mt-1 text-xs">{STATUS[r.status] ?? r.status}{r.status === "refunded" && r.amount !== undefined ? ` · ${money(r.amount)}` : r.status !== "rejected" ? ` · about ${money(r.estimate)} back` : ""}{r.decision ? ` · ${r.decision}` : ""}</p>
            </li>
          ))}
        </ul>
      )}
      {info.delivered && !canReturn && info.lines.length > 0 && <p className="mt-2 text-muted">The return and problem windows on this order have closed. If a product is faulty, message us.</p>}
      {(canReturn || canClaim) && !open && (
        <button onClick={() => setOpen(true)} className="mt-3 rounded-lg border border-ink px-4 py-2 font-semibold">{canReturn ? "Return an item or report a problem" : "My order hasn't arrived"}</button>
      )}
      {open && (
        <div className="mt-3 space-y-3">
          <ul className="divide-y divide-line rounded-xl border border-line">
            {info.lines.map((l) => (
              <li key={l.productId} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{l.brand} {l.name}</p>
                  <p className="text-xs text-muted">Sold by {l.seller} · {money(l.unitPrice)}</p>
                  {info.delivered && <p className="text-xs text-muted">{l.rule === "none" ? "Not returnable for a change of mind" : l.changeDaysLeft > 0 ? `Change of mind: ${l.changeDaysLeft} day${l.changeDaysLeft === 1 ? "" : "s"} left${l.rule === "sealed" ? " (seal intact)" : " (unopened)"}${l.returnDays > 10 ? ` · ${l.returnDays}-day seller window` : ""}` : "Change-of-mind window closed"} · Problems: {l.problemDaysLeft} days left{l.warrantyMonths ? ` (${l.warrantyMonths}-month seller warranty)` : ""}</p>}
                </div>
                <select disabled={info.delivered && (reason === "changed_mind" ? l.rule === "none" || l.changeDaysLeft <= 0 : (["damaged", "wrong"].includes(reason) ? l.fastDaysLeft : l.problemDaysLeft) <= 0)} value={pick[l.productId] ?? 0} onChange={(e) => setPick({ ...pick, [l.productId]: Number(e.target.value) })} className="rounded border border-line px-2 py-1 disabled:opacity-40">
                  {Array.from({ length: l.qty + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </li>
            ))}
          </ul>
          {info.delivered && (
            <label className="block font-semibold">Reason
              <select value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2 font-normal">{reasons.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
            </label>
          )}
          {reason === "changed_mind" && info.delivered && <p className="rounded-lg bg-[#fffaf0] p-2 text-xs">Unopened, sealed and unused items only, in their original box. A return pick-up fee is taken off the refund.</p>}
          {reason !== "changed_mind" && info.delivered && <p className="rounded-lg bg-[#f0f9fa] p-2 text-xs">Covered by the SuperYou Guarantee: full refund including delivery, or an exchange. Please add a photo.</p>}
          <label className="block font-semibold">Details (optional)<textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-line px-3 py-2 font-normal" /></label>
          {info.delivered && reason !== "changed_mind" && <label className="block font-semibold">Photo<input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="mt-1 block text-xs font-normal" /></label>}
          <div className="font-semibold">Refund to
            <div className="mt-1 flex flex-wrap gap-2 font-normal">{([["whish", "Whish"], ["credit", "SuperYou credit"], ["cash", "Cash at pick-up"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setVia(k)} className={`rounded-full border px-3 py-1 ${via === k ? "border-ink bg-ink text-white" : "border-line"}`}>{l}</button>)}</div>
          </div>
          {err && <p className="text-sale">{err}</p>}
          <div className="flex gap-2"><button disabled={busy} onClick={submit} className="rounded-lg bg-brand-500 px-4 py-2 font-semibold text-white disabled:opacity-60">{busy ? "Sending…" : "Send request"}</button><button onClick={() => setOpen(false)} className="rounded-lg border border-line px-4 py-2">Cancel</button></div>
        </div>
      )}
    </div>
  );
}
