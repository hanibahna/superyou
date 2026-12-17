"use client";

import Link from "next/link";
import { useState } from "react";
import type { Payout, SubOrder } from "@/lib/market";
import { imgUrl } from "@/lib/img";

type Off = { productId: string; slug: string; name: string; brand: string; size: string; barcode: string; image: string; ourPrice: number; price: number; stock: number; expiry: string; best: boolean; sellers: number };
type Hit = { id: string; name: string; brand: string; size: string; barcode: string; image: string; ourPrice: number; mine: { price: number; stock: number; expiry?: string } | null };
const m = (n: number) => `$${n.toFixed(2)}`;
const d = (s?: string) => (s ? new Date(s).toLocaleString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const STATUS: Record<SubOrder["status"], [string, string]> = {
  new: ["To prepare", "bg-[#fff7e6] text-[#92400e]"], ready: ["Ready, waiting for pick-up", "bg-[#eef2ff] text-[#312e81]"], picked: ["Picked up", "bg-[#f2f2f2] text-ink"],
  delivered: ["Delivered", "bg-[#ecfdf3] text-[#046c4e]"], cancelled: ["Cancelled", "bg-[#f2f2f2] text-muted"], returned: ["Returned", "bg-[#f2f2f2] text-muted"],
};

async function call(body: unknown) {
  const r = await fetch("/api/seller/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong");
  return j;
}

export function SellerPortal({ seller, cfg, subs, offers, balance, payouts }: { seller: { id: string; name: string; slug: string; area: string; demo: boolean }; cfg: { holdDays: number; orderFee: number }; subs: (SubOrder & { label: string })[]; offers: Off[]; balance: { due: number; pending: number; paid: number }; payouts: Payout[] }) {
  const [tab, setTab] = useState<"orders" | "products" | "statement">("orders");
  const [err, setErr] = useState("");
  const todo = subs.filter((s) => s.status === "new");
  const run = async (body: unknown) => { setErr(""); try { await call(body); location.reload(); } catch (e) { setErr((e as Error).message); } };
  return (
    <div className="container-x py-6 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Seller portal</p>
          <h1 className="text-2xl font-semibold">{seller.name}</h1>
          {seller.demo && <p className="text-xs text-muted">Demo seller for testing the marketplace.</p>}
        </div>
        <div className="flex gap-3 text-sm">
          <Link href={`/sellers/${seller.slug}/`} className="underline">Your shop page</Link>
          <button onClick={async () => { await fetch("/api/seller/login/", { method: "DELETE" }); location.href = "/"; }} className="underline">Sign out</button>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat k="To prepare" v={String(todo.length)} />
        <Stat k="Products listed" v={String(offers.length)} />
        <Stat k="Next payout" v={m(balance.due)} sub={balance.pending ? `+ ${m(balance.pending)} after the ${cfg.holdDays}-day returns window` : undefined} />
      </div>
      <div className="mt-5 flex gap-2">
        {([["orders", `Orders${todo.length ? ` (${todo.length})` : ""}`], ["products", "Products & prices"], ["statement", "Statement"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 text-sm ${tab === k ? "bg-ink text-white" : "border border-line"}`}>{l}</button>
        ))}
      </div>
      {err && <p className="mt-3 rounded-lg bg-sale/10 p-3 text-sm text-sale">{err}</p>}

      {tab === "orders" && (
        <div className="mt-4 space-y-3">
          {!subs.length && <p className="rounded-2xl border border-line p-6 text-center text-sm text-muted">No orders yet. They appear here as soon as a customer buys one of your products.</p>}
          {subs.map((s) => (
            <div key={s.id} className="rounded-2xl border border-line p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{s.id} <span className="font-normal text-muted">· {d(s.createdAt)} · to {s.customerArea}{s.test ? " · test order" : ""}</span></p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[s.status][1]}`}>{STATUS[s.status][0]}</span>
              </div>
              <ul className="mt-2 space-y-1">{s.lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span>{l.qty}× {l.brand} {l.name}</span><span>{m(l.lineTotal)}</span></li>)}</ul>
              <p className="mt-2 text-xs text-muted">Sale {m(s.gross)} − commission {m(s.commission)} − parcel fee {m(s.fee)} = <b className="text-ink">you get {m(s.net)}</b></p>
              {s.status === "new" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={s.label} target="_blank" rel="noreferrer" className="rounded-lg border border-ink px-3 py-1.5 text-xs font-semibold">Print label</a>
                  <button onClick={() => run({ action: "ready", subId: s.id })} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white">Packed, ready for pick-up</button>
                </div>
              )}
              {s.status === "ready" && <p className="mt-2 text-xs text-muted">Our driver will collect it on the next round. Keep the label on the bag. <a href={s.label} target="_blank" rel="noreferrer" className="underline">Label</a></p>}
            </div>
          ))}
        </div>
      )}

      {tab === "products" && <Products offers={offers} run={run} setErr={setErr} />}

      {tab === "statement" && (
        <div className="mt-4 space-y-4">
          <div className="overflow-x-auto rounded-2xl border border-line p-4">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted"><tr><th className="py-1">Order</th><th>Status</th><th className="text-right">Sale</th><th className="text-right">Commission</th><th className="text-right">Fee</th><th className="text-right">You get</th><th>Payable</th></tr></thead>
              <tbody className="divide-y divide-line">
                {subs.filter((s) => !["cancelled"].includes(s.status)).map((s) => (
                  <tr key={s.id}><td className="py-1.5 font-mono text-xs">{s.id}</td><td className="text-xs">{STATUS[s.status][0]}</td><td className="text-right">{m(s.gross)}</td><td className="text-right">{m(s.commission)}</td><td className="text-right">{m(s.fee)}</td><td className="text-right font-semibold">{m(s.net)}</td><td className="text-xs">{s.payoutId ? `Paid (${s.payoutId})` : s.payableAt ? d(s.payableAt) : "After delivery"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-2xl border border-line p-4 text-sm">
            <p className="font-semibold">Payouts</p>
            {!payouts.length && <p className="mt-1 text-muted">None yet. We pay weekly by transfer, {cfg.holdDays} days after delivery.</p>}
            <ul className="mt-2 divide-y divide-line">{payouts.map((p) => <li key={p.id} className="flex justify-between py-1.5"><span>{p.id} · {d(p.at)}{p.ref ? ` · ref ${p.ref}` : ""}</span><b>{m(p.amount)}</b></li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return <div className="rounded-2xl border border-line p-4"><p className="text-xs text-muted">{k}</p><p className="mt-1 text-2xl font-semibold">{v}</p>{sub && <p className="text-xs text-muted">{sub}</p>}</div>;
}

function Products({ offers, run, setErr }: { offers: Off[]; run: (b: unknown) => Promise<void>; setErr: (s: string) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [edit, setEdit] = useState<Record<string, { price: string; stock: string; expiry: string }>>({});
  const [csv, setCsv] = useState("");
  const [csvMsg, setCsvMsg] = useState("");
  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch(`/api/seller/?q=${encodeURIComponent(q)}`);
    const j = await r.json().catch(() => ({ items: [] }));
    setHits(j.items ?? []);
  };
  const val = (id: string, base: { price: number; stock: number; expiry?: string }) => edit[id] ?? { price: String(base.price), stock: String(base.stock), expiry: base.expiry ?? "" };
  const save = (id: string, base: { price: number; stock: number; expiry?: string }) => {
    const v = val(id, base);
    const price = Number(v.price), stock = Math.floor(Number(v.stock));
    if (!(price > 0) || !(stock >= 0)) return setErr("Please enter a price and a stock number.");
    return run({ action: "offer", productId: id, price, stock, expiry: v.expiry });
  };
  const row = (id: string, base: { price: number; stock: number; expiry?: string }) => {
    const v = val(id, base);
    const up = (k: "price" | "stock" | "expiry") => (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, [id]: { ...v, [k]: e.target.value } });
    return (
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs">$<input value={v.price} onChange={up("price")} inputMode="decimal" className="ml-1 w-20 rounded border border-line px-2 py-1 text-sm" /></label>
        <label className="text-xs">Stock<input value={v.stock} onChange={up("stock")} inputMode="numeric" className="ml-1 w-16 rounded border border-line px-2 py-1 text-sm" /></label>
        <label className="text-xs">Expiry<input value={v.expiry} onChange={up("expiry")} placeholder="2027-06" className="ml-1 w-20 rounded border border-line px-2 py-1 text-sm" /></label>
        <button onClick={() => save(id, base)} className="rounded-lg bg-ink px-3 py-1 text-xs font-semibold text-white">Save</button>
      </div>
    );
  };
  return (
    <div className="mt-4 space-y-5">
      <form onSubmit={search} className="rounded-2xl border border-line p-4">
        <p className="font-semibold">Add a product</p>
        <p className="text-xs text-muted">Search our catalogue by barcode, brand or name, then set your price and stock. Photos and descriptions are already there.</p>
        <div className="mt-2 flex gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Scan or type a barcode, or e.g. La Roche-Posay Effaclar" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" /><button className="rounded-lg bg-ink px-4 text-sm font-semibold text-white">Search</button></div>
        {hits && (
          <ul className="mt-3 divide-y divide-line">
            {!hits.length && <li className="py-3 text-sm text-muted">Not in the catalogue yet. Send us the barcode and we&apos;ll add it.</li>}
            {hits.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {h.image ? <img src={imgUrl(h.image, 96)} alt="" className="h-12 w-12 rounded border border-line object-contain" /> : <span className="h-12 w-12" />}
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{h.brand} {h.name}</p><p className="text-xs text-muted">{h.size}{h.barcode ? ` · ${h.barcode}` : ""} · SuperYou sells at ${h.ourPrice.toFixed(2)}{h.mine ? " · already listed" : ""}</p></div>
                {row(h.id, h.mine ?? { price: h.ourPrice, stock: 5 })}
              </li>
            ))}
          </ul>
        )}
      </form>

      <div className="overflow-x-auto rounded-2xl border border-line p-4">
        <p className="font-semibold">Your products ({offers.length})</p>
        <ul className="mt-2 divide-y divide-line">
          {offers.map((o) => (
            <li key={o.productId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {o.image ? <img src={imgUrl(o.image, 96)} alt="" className="h-12 w-12 rounded border border-line object-contain" /> : <span className="h-12 w-12" />}
              <div className="min-w-0 flex-1">
                <Link href={`/products/${o.slug}/`} className="truncate font-semibold hover:underline">{o.brand} {o.name}</Link>
                <p className="text-xs text-muted">{o.size} · {o.sellers} sellers · SuperYou ${o.ourPrice.toFixed(2)} · {o.best ? <b className="text-[#046c4e]">you have the best price</b> : "another seller is cheaper"}{o.stock === 0 ? " · sold out" : ""}</p>
              </div>
              {row(o.productId, { price: o.price, stock: o.stock, expiry: o.expiry })}
              <button onClick={() => confirm("Stop selling this product?") && run({ action: "remove", productId: o.productId })} className="text-xs text-muted underline">Remove</button>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-line p-4">
        <p className="font-semibold">Upload a price list</p>
        <p className="text-xs text-muted">One product per line: barcode (or SKU), price, stock, expiry (optional, YYYY-MM). Paste from Excel.</p>
        <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} placeholder={"3337875545822, 18.50, 12, 2027-08\n3337875597197, 22.00, 4"} className="mt-2 w-full rounded-lg border border-line px-3 py-2 font-mono text-xs" />
        <button onClick={async () => { setCsvMsg(""); try { const j = await call({ action: "csv", text: csv }); setCsvMsg(`Updated ${j.done} product${j.done === 1 ? "" : "s"}.${j.missedCount ? ` Not found or not valid: ${j.missed.join(", ")}${j.missedCount > j.missed.length ? "…" : ""}` : ""}`); } catch (e) { setCsvMsg((e as Error).message); } }} className="mt-2 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Upload</button>
        {csvMsg && <p className="mt-2 text-sm">{csvMsg} <button onClick={() => location.reload()} className="underline">Refresh list</button></p>}
      </div>
    </div>
  );
}
