"use client";

import Link from "next/link";
import { useState } from "react";
import { imgUrl } from "@/lib/img";

export type Off = { productId: string; slug: string; name: string; brand: string; size: string; barcode: string; image: string; ourPrice: number; price: number; stock: number; expiry: string; best: boolean; sellers: number; returnDays?: number; warrantyMonths?: number; wasPrice?: number; dealUntil?: string };
type Hit = { id: string; name: string; brand: string; size: string; barcode: string; image: string; ourPrice: number; mine: { price: number; stock: number; expiry?: string } | null };
export async function call(body: unknown) {
  const r = await fetch("/api/seller/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong");
  return j;
}

export function Inventory({ offers, run, setErr }: { offers: Off[]; run: (b: unknown) => Promise<void>; setErr: (s: string) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [edit, setEdit] = useState<Record<string, { price: string; stock: string; expiry: string; returnDays: string; warrantyMonths: string }>>({});
  const [csv, setCsv] = useState("");
  const [csvMsg, setCsvMsg] = useState("");
  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await fetch(`/api/seller/?q=${encodeURIComponent(q)}`);
    const j = await r.json().catch(() => ({ items: [] }));
    setHits(j.items ?? []);
  };
  type Base = { price: number; stock: number; expiry?: string; returnDays?: number; warrantyMonths?: number };
  const val = (id: string, base: Base) => edit[id] ?? { price: String(base.price), stock: String(base.stock), expiry: base.expiry ?? "", returnDays: base.returnDays ? String(base.returnDays) : "", warrantyMonths: base.warrantyMonths ? String(base.warrantyMonths) : "" };
  const save = (id: string, base: Base) => {
    const v = val(id, base);
    const price = Number(v.price), stock = Math.floor(Number(v.stock));
    if (!(price > 0) || !(stock >= 0)) return setErr("Please enter a price and a stock number.");
    return run({ action: "offer", productId: id, price, stock, expiry: v.expiry, ...(v.returnDays ? { returnDays: Number(v.returnDays) } : {}), ...(v.warrantyMonths !== "" ? { warrantyMonths: Math.max(0, Math.round(Number(v.warrantyMonths) || 0)) } : {}) });
  };
  const row = (id: string, base: Base) => {
    const v = val(id, base);
    const up = (k: "price" | "stock" | "expiry" | "returnDays" | "warrantyMonths") => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdit({ ...edit, [id]: { ...v, [k]: e.target.value } });
    return (
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs">$<input value={v.price} onChange={up("price")} inputMode="decimal" className="ml-1 w-20 rounded border border-line px-2 py-1 text-sm" /></label>
        <label className="text-xs">Stock<input value={v.stock} onChange={up("stock")} inputMode="numeric" className="ml-1 w-16 rounded border border-line px-2 py-1 text-sm" /></label>
        <label className="text-xs">Expiry<input value={v.expiry} onChange={up("expiry")} placeholder="2027-06" className="ml-1 w-20 rounded border border-line px-2 py-1 text-sm" /></label>
        <label className="text-xs" title="Your own return window on this offer; SuperYou's 10 days is the minimum">Returns<select value={v.returnDays} onChange={up("returnDays")} className="ml-1 rounded border border-line px-1 py-1 text-sm"><option value="">Default</option><option value="10">10 days</option><option value="14">14 days</option><option value="30">30 days</option></select></label>
        <label className="text-xs" title="Optional seller warranty, for devices">Warranty<input value={v.warrantyMonths} onChange={up("warrantyMonths")} inputMode="numeric" placeholder="0" className="ml-1 w-12 rounded border border-line px-2 py-1 text-sm" />mo</label>
        <button onClick={() => save(id, base)} className="rounded-lg bg-ink px-3 py-1 text-xs font-semibold text-white">Save</button>
      </div>
    );
  };
  return (
    <div className="space-y-5">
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
              {row(o.productId, { price: o.price, stock: o.stock, expiry: o.expiry, returnDays: o.returnDays, warrantyMonths: o.warrantyMonths })}
              <DealButton o={o} run={run} />
              <button onClick={() => confirm("Stop selling this product?") && run({ action: "remove", productId: o.productId })} className="text-xs text-muted underline">Remove</button>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-line p-4">
        <p className="font-semibold">Upload a price list</p>
        <p className="text-xs text-muted">One product per line: barcode (or SKU), price, stock, expiry (optional, YYYY-MM). Upload an Excel or CSV file, or paste from Excel. <a href={"data:text/csv;charset=utf-8," + encodeURIComponent("barcode,price,stock,expiry\n" + offers.map((o) => `${o.barcode || o.productId},${o.price},${o.stock},${o.expiry}`).join("\n"))} download="superyou-price-list.csv" className="text-brand-700 underline">Download your list as a template</a></p>
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:border-ink">Choose file (.xlsx or .csv)
          <input type="file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            setCsvMsg("Uploading…");
            try {
              const j = /\.xlsx$/i.test(f.name)
                ? await call({ action: "xlsx", data: btoa(Array.from(new Uint8Array(await f.arrayBuffer()), (b) => String.fromCharCode(b)).join("")) })
                : await call({ action: "csv", text: await f.text() });
              setCsvMsg(`Updated ${j.done} product${j.done === 1 ? "" : "s"} from ${f.name}.${j.missedCount ? ` Not found or not valid: ${j.missed.join(", ")}${j.missedCount > j.missed.length ? "…" : ""}` : ""}`);
            } catch (err) { setCsvMsg((err as Error).message); }
          }} />
        </label>
        <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} placeholder={"3337875545822, 18.50, 12, 2027-08\n3337875597197, 22.00, 4"} className="mt-2 w-full rounded-lg border border-line px-3 py-2 font-mono text-xs" />
        <button onClick={async () => { setCsvMsg(""); try { const j = await call({ action: "csv", text: csv }); setCsvMsg(`Updated ${j.done} product${j.done === 1 ? "" : "s"}.${j.missedCount ? ` Not found or not valid: ${j.missed.join(", ")}${j.missedCount > j.missed.length ? "…" : ""}` : ""}`); } catch (e) { setCsvMsg((e as Error).message); } }} className="mt-2 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Upload</button>
        {csvMsg && <p className="mt-2 text-sm">{csvMsg} <button onClick={() => location.reload()} className="underline">Refresh list</button></p>}
      </div>
    </div>
  );
}

/** Start or end a seller deal: a lower price until a date, shown against the seller's own earlier price. */
function DealButton({ o, run }: { o: Off; run: (b: unknown) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const live = !!o.wasPrice && !!o.dealUntil && o.dealUntil >= new Date().toISOString().slice(0, 10);
  const [price, setPrice] = useState("");
  const [until, setUntil] = useState(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
  if (live) return <span className="text-xs"><b className="text-[#cc0c39]">Deal</b> ${o.price.toFixed(2)} (was ${o.wasPrice!.toFixed(2)}) until {o.dealUntil} · <button onClick={() => run({ action: "deal", productId: o.productId, end: true })} className="underline">End deal</button></span>;
  if (!open) return <button onClick={() => setOpen(true)} className="text-xs font-semibold text-brand-700 underline">Run a deal</button>;
  return (
    <span className="flex flex-wrap items-center gap-1 rounded-lg bg-[#fff4e5] p-1 text-xs">
      Deal $<input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder={(o.price * 0.9).toFixed(2)} className="w-16 rounded border border-line px-1 py-0.5" />
      until <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} className="rounded border border-line px-1 py-0.5" />
      <button onClick={() => run({ action: "deal", productId: o.productId, price: Number(price), until })} className="rounded bg-ink px-2 py-0.5 font-semibold text-white">Start</button>
      <button onClick={() => setOpen(false)} className="underline">Cancel</button>
      <span className="w-full text-[11px] text-muted">Shown as a saving against your current ${o.price.toFixed(2)}, which must have been your price for at least 7 days. Up to 14 days.</span>
    </span>
  );
}
