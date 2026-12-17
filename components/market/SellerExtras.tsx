"use client";

import Link from "next/link";
import { useState } from "react";
import type { SubOrder } from "@/lib/market";
import { call } from "./SellerInventory";

const card = "rounded-xl border border-[#d5d9d9] bg-white p-4 shadow-[0_1px_2px_rgba(15,17,17,.08)]";
const inp = "mt-1 w-full rounded-lg border border-[#a6a6a6] bg-white px-3 py-2 text-sm outline-none focus:border-[#e77600] focus:ring-2 focus:ring-[#e77600]/30";
const d = (s?: string) => (s ? new Date(s).toLocaleString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export type SellerQ = { id: string; productId: string; product: string; slug: string; q: string; at: string; mine?: string; others: { byName: string; a: string }[] };
export type SellerMsg = { from: "seller" | "superyou"; text: string; at: string };
export type SellerReq = { id: string; at: string; status: "new" | "approved" | "declined"; brand: string; name: string; size: string; reply?: string; slug?: string };
export type Note = { tone: "warn" | "info"; text: string; href: string };

/** Things that need the seller: shown on the dashboard (WhatsApp alerts come when the shop goes live). */
export function Notifications({ notes }: { notes: Note[] }) {
  return (
    <section className={card}>
      <h2 className="font-bold">Notifications</h2>
      {!notes.length ? <p className="mt-1 text-sm text-muted">Nothing needs you right now.</p> : (
        <ul className="mt-2 divide-y divide-line text-sm">
          {notes.map((n, i) => <li key={i} className="flex items-center gap-2 py-2"><span className={`h-2 w-2 shrink-0 rounded-full ${n.tone === "warn" ? "bg-[#f5a524]" : "bg-[#007185]"}`} /><Link href={n.href} className="hover:underline">{n.text}</Link></li>)}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted">On the live shop these also come by WhatsApp and email.</p>
    </section>
  );
}

/** Customers' questions about the products this seller lists. Answers show on the product page with the store name. */
export function Questions({ items }: { items: SellerQ[] }) {
  const [text, setText] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [sent, setSent] = useState<Record<string, string>>({});
  const open = items.filter((q) => !q.mine && !sent[q.id]);
  const answer = async (q: SellerQ) => {
    setErr("");
    try { await call({ action: "answer", productId: q.productId, qid: q.id, a: text[q.id] ?? "" }); setSent({ ...sent, [q.id]: text[q.id] ?? "" }); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <section className={`${card} space-y-3`}>
      <div><h2 className="font-bold">Customer questions</h2><p className="text-sm text-muted">Questions about products you sell. Answer about the product only (size, ingredients, dates, use). No medical advice, prices elsewhere, phone numbers or links. Your answer shows on the product page with your store name.</p></div>
      {err && <p className="text-sm text-sale">{err}</p>}
      {!items.length && <p className="text-sm text-muted">No questions yet.</p>}
      {open.length > 0 && <p className="text-sm font-semibold">{open.length} waiting for an answer</p>}
      <ul className="divide-y divide-line">
        {items.map((q) => (
          <li key={q.id} className="py-3 text-sm">
            <p className="text-xs text-muted"><Link href={`/products/${q.slug}/#questions`} className="hover:underline">{q.product}</Link> · {d(q.at)}</p>
            <p className="mt-1 font-semibold">{q.q}</p>
            {q.others.map((o, i) => <p key={i} className="mt-1 text-xs text-muted">{o.byName}: {o.a}</p>)}
            {q.mine || sent[q.id] ? <p className="mt-1 text-[#067d62]">Your answer: {q.mine ?? sent[q.id]}</p> : (
              <div className="mt-2 flex gap-2"><input value={text[q.id] ?? ""} onChange={(e) => setText({ ...text, [q.id]: e.target.value })} maxLength={800} placeholder="Your answer" className="min-w-0 flex-1 rounded-lg border border-[#a6a6a6] px-3 py-1.5" /><button onClick={() => answer(q)} className="rounded-lg bg-[#ffd814] px-3 font-semibold">Answer</button></div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One conversation with the SuperYou team. */
export function Messages({ msgs }: { msgs: SellerMsg[] }) {
  const [list, setList] = useState(msgs);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setErr("");
    try { await call({ action: "message", text: text.trim() }); setList([...list, { from: "seller", text: text.trim(), at: new Date().toISOString() }]); setText(""); } catch (e2) { setErr((e2 as Error).message); }
  };
  return (
    <section className={`${card} max-w-3xl`}>
      <h2 className="font-bold">Messages with SuperYou</h2>
      <p className="text-sm text-muted">Questions about orders, pick-ups, payouts or your account. We usually reply within one working day.</p>
      <div className="mt-3 max-h-[28rem] space-y-2 overflow-y-auto rounded-lg bg-[#f7f8f8] p-3">
        {!list.length && <p className="text-sm text-muted">No messages yet.</p>}
        {list.map((m, i) => (
          <div key={i} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.from === "seller" ? "ms-auto bg-[#e7f4f5]" : "bg-white shadow-sm"}`}>
            <p className="whitespace-pre-wrap">{m.text}</p>
            <p className="mt-0.5 text-[10px] text-muted">{m.from === "seller" ? "You" : "SuperYou"} · {d(m.at)}</p>
          </div>
        ))}
      </div>
      <form onSubmit={send} className="mt-3 flex gap-2"><textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder="Write to the SuperYou team" className="min-w-0 flex-1 rounded-lg border border-[#a6a6a6] px-3 py-2 text-sm" /><button className="rounded-lg bg-[#ffd814] px-4 font-semibold">Send</button></form>
      {err && <p className="mt-1 text-sm text-sale">{err}</p>}
    </section>
  );
}

/** Ask SuperYou to add a product that is not in the catalogue yet. */
export function RequestProduct({ categories, mine }: { categories: string[]; mine: SellerReq[] }) {
  const [f, setF] = useState({ brand: "", name: "", size: "", barcode: "", category: "", price: "", stock: "", image: "", link: "", description: "", note: "" });
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg("");
    try { await call({ action: "request", ...f, price: Number(f.price), stock: Math.floor(Number(f.stock) || 0) }); setMsg("Sent. We check the product and add it, usually within 2 working days; your offer goes live with it."); setF({ ...f, brand: "", name: "", size: "", barcode: "", image: "", link: "", description: "", note: "" }); } catch (e2) { setMsg((e2 as Error).message); }
  };
  return (
    <section className={card}>
      <div className="flex items-baseline justify-between gap-3"><h2 className="font-bold">Request a new product</h2>{!open && <button onClick={() => setOpen(true)} className="text-sm font-semibold text-[#007185] hover:underline">Not in the catalogue? Request it</button>}</div>
      {open && (
        <form onSubmit={send} className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
          <label className="font-semibold">Brand<input required value={f.brand} onChange={set("brand")} className={inp} /></label>
          <label className="font-semibold">Product name<input required value={f.name} onChange={set("name")} className={inp} /></label>
          <label className="font-semibold">Size<input value={f.size} onChange={set("size")} placeholder="50 ml" className={inp} /></label>
          <label className="font-semibold">Barcode<input required value={f.barcode} onChange={set("barcode")} inputMode="numeric" className={inp} /></label>
          <label className="font-semibold">Category<select required value={f.category} onChange={set("category")} className={inp}><option value="">Choose</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-2"><label className="font-semibold">Your price $<input required value={f.price} onChange={set("price")} inputMode="decimal" className={inp} /></label><label className="font-semibold">Stock<input required value={f.stock} onChange={set("stock")} inputMode="numeric" className={inp} /></label></div>
          <label className="font-semibold sm:col-span-2">Photo link (brand site or distributor, https)<input value={f.image} onChange={set("image")} placeholder="https://…" className={inp} /></label>
          <label className="font-semibold sm:col-span-2">Brand page link (optional)<input value={f.link} onChange={set("link")} placeholder="https://…" className={inp} /></label>
          <label className="font-semibold sm:col-span-2">Short description (from the pack)<textarea value={f.description} onChange={set("description")} rows={3} className={inp} /></label>
          <label className="font-semibold sm:col-span-2">Note to SuperYou (optional)<input value={f.note} onChange={set("note")} className={inp} /></label>
          <p className="text-xs text-muted sm:col-span-2">Only genuine products from authorised distributors, with Ministry of Public Health registration where required. We may ask for the invoice.</p>
          <div className="flex gap-2 sm:col-span-2"><button className="rounded-lg bg-[#ffd814] px-4 py-2 font-semibold">Send request</button><button type="button" onClick={() => setOpen(false)} className="text-sm underline">Close</button></div>
        </form>
      )}
      {msg && <p className="mt-2 text-sm">{msg}</p>}
      {mine.length > 0 && (
        <ul className="mt-3 divide-y divide-line text-sm">
          {mine.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 py-1.5"><span>{r.brand} {r.name} {r.size}{r.reply ? <span className="block text-xs text-muted">{r.reply}</span> : null}</span><span className={`text-xs font-semibold ${r.status === "approved" ? "text-[#067d62]" : r.status === "declined" ? "text-sale" : "text-muted"}`}>{r.status === "approved" && r.slug ? <Link href={`/products/${r.slug}/`} className="underline">Added</Link> : r.status === "new" ? "Waiting" : r.status === "approved" ? "Added" : "Declined"}</span></li>)}
        </ul>
      )}
    </section>
  );
}

/** Change the sign-in password. */
export function PasswordBox({ hasAccount }: { hasAccount: boolean }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState("");
  if (!hasAccount) return <section className={`${card} max-w-2xl text-sm`}><h2 className="font-bold">Sign-in</h2><p className="mt-1 text-muted">You sign in with a link from the SuperYou team. Ask us in Messages for a new link.</p></section>;
  return (
    <section className={`${card} max-w-2xl space-y-2 text-sm`}>
      <h2 className="font-bold">Change password</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="font-semibold">Current password<input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} className={inp} /></label>
        <label className="font-semibold">New password (8+ characters)<input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} className={inp} /></label>
      </div>
      <button onClick={async () => { setMsg(""); try { await call({ action: "password", current: cur, next }); setCur(""); setNext(""); setMsg("Password changed."); } catch (e) { setMsg((e as Error).message); } }} className="rounded-lg bg-[#ffd814] px-4 py-2 font-semibold">Change password</button>
      {msg && <p>{msg}</p>}
      <p className="text-xs text-muted">Forgot it? Ask the SuperYou team for a sign-in link (Messages, or the number in your seller agreement).</p>
    </section>
  );
}

/** Download a month's statement as CSV (opens in Excel). */
export function StatementCsv({ subs, adjustments }: { subs: SubOrder[]; adjustments: { at: string; reason: string; amount: number; payoutId?: string }[] }) {
  const months = [...new Set([...subs.map((s) => s.createdAt.slice(0, 7)), ...adjustments.map((a) => a.at.slice(0, 7))])].sort().reverse();
  const [mo, setMo] = useState(months[0] ?? new Date().toISOString().slice(0, 7));
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = () => {
    const rows = [["Date", "Type", "Reference", "Status", "Items", "Sale", "Commission", "Fee", "Net", "Payout"]];
    for (const s of subs.filter((x) => x.createdAt.startsWith(mo) && x.status !== "cancelled")) rows.push([s.createdAt.slice(0, 10), "Order", s.id, s.status, s.lines.map((l) => `${l.qty}x ${l.brand} ${l.name}`).join("; "), s.gross.toFixed(2), (-s.commission).toFixed(2), (-s.fee).toFixed(2), s.net.toFixed(2), s.payoutId ?? ""]);
    for (const a of adjustments.filter((x) => x.at.startsWith(mo))) rows.push([a.at.slice(0, 10), "Adjustment", "", "", a.reason, "", "", "", a.amount.toFixed(2), a.payoutId ?? ""]);
    const net = rows.slice(1).reduce((t, r) => t + Number(r[8] || 0), 0);
    rows.push(["", "", "", "", "Total", "", "", "", net.toFixed(2), ""]);
    return "\ufeff" + rows.map((r) => r.map(q).join(",")).join("\r\n");
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold">Monthly statement</span>
      <select value={mo} onChange={(e) => setMo(e.target.value)} className="rounded-lg border border-[#a6a6a6] px-2 py-1">{(months.length ? months : [mo]).map((m) => <option key={m} value={m}>{new Date(m + "-15").toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</option>)}</select>
      <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv())}`} download={`superyou-statement-${mo}.csv`} className="rounded-lg border border-[#d5d9d9] px-3 py-1 font-semibold hover:border-ink">Download CSV</a>
    </div>
  );
}
