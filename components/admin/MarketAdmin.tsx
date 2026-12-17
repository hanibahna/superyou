"use client";

import Link from "next/link";
import { useState } from "react";
import type { Application, MarketCfg, Payout, Seller, SubOrder } from "@/lib/market";
import type { ReturnReq } from "@/lib/market-returns";
import type { ProductRequest } from "@/lib/market-extra";
import { DEFAULT_PRODUCT_RULES, PLATFORM_PROMISE, RETURN_RULE_TEXT, ruleFor, type ProductRule } from "@/lib/market-promise";

type Row = Seller & { offers: number; bal: { due: number; pending: number; dueIds: string[]; paid: number; adjIds?: string[] } };
const m = (n: number) => `$${n.toFixed(2)}`;
const d = (s?: string) => (s ? new Date(s).toLocaleString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const TABS = ["Overview", "Applications", "Sellers", "Pick-up round", "Returns", "Payouts", "Product requests", "Questions", "Messages", "Commission", "Product rules"] as const;
type AQ = { id: string; productId: string; product: string; slug: string; q: string; at: string };
type AThread = { sellerId: string; seller: string; msgs: { from: "seller" | "superyou"; text: string; at: string }[]; unread: number };

async function post(body: unknown) {
  const r = await fetch("/api/admin/market/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong");
  return j;
}

export function MarketAdmin({ cfg, categories, stats, sellers, apps, subs, payouts, returns, questions, threads, requests }: { cfg: MarketCfg; categories: string[]; stats: Record<string, number>; sellers: Row[]; apps: Application[]; subs: SubOrder[]; payouts: Payout[]; returns: ReturnReq[]; questions: AQ[]; threads: AThread[]; requests: ProductRequest[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [msg, setMsg] = useState("");
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const name = (id: string) => sellers.find((s) => s.id === id)?.name ?? id;
  const run = async (body: unknown, reload = true) => {
    setMsg("");
    try { const j = await post(body); if (reload) location.reload(); return j; } catch (e) { setMsg((e as Error).message); }
  };
  const newApps = apps.filter((a) => a.status === "new").length;
  const toPick = subs.filter((s) => s.status === "ready" || s.status === "new");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Marketplace</h1>
        <p className="text-sm text-muted">Test copy of the shop with other sellers. Sellers set their own prices; SuperYou collects the payment, picks up from the seller, delivers, and pays the seller weekly after the {cfg.holdDays}-day returns window.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 text-sm ${tab === t ? "bg-ink text-white" : "bg-white shadow-sm"}`}>
            {t}{t === "Applications" && newApps ? ` (${newApps})` : ""}{t === "Pick-up round" && toPick.length ? ` (${toPick.length})` : ""}{t === "Questions" && questions.length ? ` (${questions.length})` : ""}{t === "Messages" && threads.some((x) => x.unread) ? ` (${threads.reduce((a, x) => a + x.unread, 0)})` : ""}{t === "Product requests" && requests.some((r) => r.status === "new") ? ` (${requests.filter((r) => r.status === "new").length})` : ""}{t === "Returns" && returns.filter((r) => !["refunded", "rejected"].includes(r.status)).length ? ` (${returns.filter((r) => !["refunded", "rejected"].includes(r.status)).length})` : ""}
          </button>
        ))}
      </div>
      {msg && <p className="rounded-lg bg-sale/10 p-3 text-sm text-sale">{msg}</p>}
      {link && (
        <div className="rounded-xl bg-[#ecfdf3] p-4 text-sm">
          <p className="font-semibold">Sign-in link for {link.name} (valid 30 days). Send it to the seller only.</p>
          <input readOnly value={link.url} onFocus={(e) => e.target.select()} className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2 font-mono text-xs" />
          <div className="mt-2 flex gap-3">
            <button onClick={() => navigator.clipboard.writeText(link.url)} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white">Copy</button>
            <a href={link.url} target="_blank" rel="noreferrer" className="rounded-lg border border-ink px-3 py-1.5 text-xs font-semibold">Open the seller portal</a>
          </div>
        </div>
      )}

      {tab === "Overview" && (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {[["Active sellers", stats.sellers], ["Products with other sellers", stats.products], ["Seller offers", stats.offers], ["Seller orders to pick up", stats.open], ["Seller sales (GMV)", m(stats.gmv)], ["Commission + fees earned", m(stats.take)]].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-muted">{k}</p><p className="mt-1 text-2xl font-semibold">{v}</p></div>
          ))}
          <div className="col-span-2 rounded-xl bg-white p-4 text-sm shadow-sm md:col-span-3">
            <p className="font-semibold">How an order flows</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
              <li>The customer buys from one or more sellers in one basket and pays SuperYou (cash on delivery or card).</li>
              <li>Each seller sees their part in the seller portal, packs it and taps <b>Ready for pick-up</b> (with a printed label).</li>
              <li>The driver collects on the <b>Pick-up round</b>, the team checks and consolidates, then delivers one parcel.</li>
              <li>When the order is delivered, the seller&apos;s net (sale − commission − ${cfg.orderFee.toFixed(2)} fee) becomes payable after {cfg.holdDays} days.</li>
            </ol>
            <div className="mt-3 flex flex-wrap gap-3">
              <Link href="/sell/" className="underline">Seller sign-up page</Link>
              <button onClick={() => confirm("Remove the 3 demo sellers and all their offers?") && run({ action: "demo", add: false })} className="underline">Remove demo sellers</button>
              <button onClick={() => run({ action: "demo", add: true })} className="underline">Add demo sellers again</button>
            </div>
          </div>
          <BannerEdit cfg={cfg} run={run} />
        </section>
      )}

      {tab === "Applications" && (
        <section className="space-y-3">
          {!apps.length && <p className="rounded-xl bg-white p-6 text-center text-sm text-muted shadow-sm">No applications yet. Sellers apply on <Link href="/sell/" className="underline">/sell</Link>.</p>}
          {apps.map((a) => (
            <div key={a.id} className="rounded-xl bg-white p-4 text-sm shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{a.business} <span className="font-normal text-muted">· {a.kind} · {a.city}</span></p>
                  <p className="text-xs text-muted">{a.id} · {d(a.at)} · {a.legalName}{a.licence ? ` · licence ${a.licence}` : ""}{a.vat ? ` · VAT ${a.vat}` : ""}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.status === "new" ? "bg-[#fff7e6] text-[#92400e]" : a.status === "approved" ? "bg-[#ecfdf3] text-[#046c4e]" : "bg-[#f2f2f2] text-muted"}`}>{a.status}</span>
              </div>
              <p className="mt-2">{a.contact} · {a.phone} · {a.email}</p>
              <p className="text-muted">{a.address}</p>
              {a.categories.length > 0 && <p className="mt-1 text-xs">Sells: {a.categories.join(", ")}{a.catalogueSize ? ` · about ${a.catalogueSize} products` : ""}</p>}
              {a.message && <p className="mt-2 whitespace-pre-line rounded-lg bg-[#f7f7f7] p-2 text-xs">{a.message}</p>}
              {a.docs.length > 0 && <p className="mt-2 flex flex-wrap gap-3 text-xs">{a.docs.map((x, i) => <a key={i} href={`/api/admin/market/?doc=${a.id}&n=${i}`} target="_blank" rel="noreferrer" className="underline">📎 {x.name}</a>)}</p>}
              {a.status === "new" && (
                <div className="mt-3 flex gap-2">
                  <button onClick={async () => { const j = await run({ action: "approve", id: a.id }, false); if (j?.link) { setLink({ name: a.business, url: j.link }); } }} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white">Approve and create seller</button>
                  <button onClick={() => run({ action: "decline", id: a.id })} className="rounded-lg border border-line px-3 py-1.5 text-xs">Decline</button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {tab === "Sellers" && (
        <section className="overflow-x-auto rounded-xl bg-white p-4 shadow-sm">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted"><tr><th className="py-1">Seller</th><th>Area</th><th className="text-right">Offers</th><th className="text-right">Due</th><th className="text-right">Pending</th><th>Status</th><th /></tr></thead>
            <tbody className="divide-y divide-line">
              {sellers.map((s) => (
                <tr key={s.id}>
                  <td className="py-2"><Link href={`/sellers/${s.slug}/`} className="font-semibold underline">{s.name}</Link>{s.demo && <span className="ml-1 rounded bg-[#f2f2f2] px-1 text-[10px]">DEMO</span>}<p className="text-xs text-muted">{s.kind} · ★ {s.rating.toFixed(1)} ({s.ratings})</p></td>
                  <td>{s.area}</td>
                  <td className="text-right">{s.offers}</td>
                  <td className="text-right font-semibold">{m(s.bal.due)}</td>
                  <td className="text-right text-muted">{m(s.bal.pending)}</td>
                  <td><button onClick={() => run({ action: "status", sellerId: s.id, status: s.status === "active" ? "paused" : "active" })} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.status === "active" ? "bg-[#ecfdf3] text-[#046c4e]" : "bg-[#f2f2f2] text-muted"}`}>{s.status}</button></td>
                  <td className="text-right"><button onClick={async () => { const j = await run({ action: "link", sellerId: s.id }, false); if (j?.link) setLink({ name: s.name, url: j.link }); }} className="text-xs underline">Sign-in link</button></td>
                </tr>
              ))}
              {!sellers.length && <tr><td colSpan={7} className="py-6 text-center text-muted">No sellers yet.</td></tr>}
            </tbody>
          </table>
        </section>
      )}

      {tab === "Pick-up round" && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><p className="text-sm text-muted">Seller parcels to collect today, grouped by seller. Print this page for the driver.</p><button onClick={() => print()} className="rounded-lg border border-ink px-3 py-1.5 text-xs font-semibold">Print</button></div>
          {[...new Set(toPick.map((s) => s.sellerId))].map((sid) => {
            const seller = sellers.find((x) => x.id === sid);
            const list = toPick.filter((s) => s.sellerId === sid);
            return (
              <div key={sid} className="rounded-xl bg-white p-4 text-sm shadow-sm">
                <p className="font-semibold">{name(sid)} <span className="font-normal text-muted">· {seller?.pickup || seller?.area}{seller?.phone ? ` · ${seller.phone}` : ""}</span></p>
                <ul className="mt-2 divide-y divide-line">
                  {list.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-3 py-2">
                      <span className="font-mono text-xs">{s.id}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.status === "ready" ? "bg-[#ecfdf3] text-[#046c4e]" : "bg-[#fff7e6] text-[#92400e]"}`}>{s.status === "ready" ? "Ready" : "Being prepared"}</span>
                      <span className="flex-1 text-xs text-muted">{s.lines.map((l) => `${l.qty}× ${l.brand} ${l.name}`).join(" · ")}</span>
                      {s.test && <span className="text-xs text-muted">test</span>}
                      <Link href={`/admin/orders/${s.orderId}/`} className="text-xs underline">Order</Link>
                      <button onClick={() => run({ action: "picked", subId: s.id })} className="rounded-lg bg-ink px-3 py-1 text-xs font-semibold text-white">Picked up</button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {!toPick.length && <p className="rounded-xl bg-white p-6 text-center text-sm text-muted shadow-sm">Nothing to collect.</p>}
          <details className="rounded-xl bg-white p-4 text-sm shadow-sm">
            <summary className="cursor-pointer font-semibold">All seller orders ({subs.length})</summary>
            <table className="mt-2 w-full text-xs">
              <thead className="text-left text-muted"><tr><th>Sub-order</th><th>Seller</th><th>Status</th><th className="text-right">Sale</th><th className="text-right">Commission</th><th className="text-right">Fee</th><th className="text-right">Seller gets</th></tr></thead>
              <tbody className="divide-y divide-line">
                {subs.map((s) => <tr key={s.id}><td className="py-1 font-mono">{s.id}{s.test ? " (test)" : ""}</td><td>{name(s.sellerId)}</td><td>{s.status}</td><td className="text-right">{m(s.gross)}</td><td className="text-right">{m(s.commission)}</td><td className="text-right">{m(s.fee)}</td><td className="text-right font-semibold">{m(s.net)}</td></tr>)}
              </tbody>
            </table>
          </details>
        </section>
      )}

      {tab === "Returns" && <Returns returns={returns} name={name} />}
      {tab === "Payouts" && <Payouts sellers={sellers} payouts={payouts} run={run} />}
      {tab === "Product requests" && <Requests requests={requests} name={name} categories={categories} run={run} />}
      {tab === "Questions" && <AdminQuestions items={questions} run={run} />}
      {tab === "Messages" && <AdminMessages threads={threads} run={run} />}
      {tab === "Commission" && <Commission cfg={cfg} categories={categories} run={run} />}
      {tab === "Product rules" && <Rules cfg={cfg} categories={categories} run={run} />}
    </div>
  );
}

function Payouts({ sellers, payouts, run }: { sellers: Row[]; payouts: Payout[]; run: (b: unknown, reload?: boolean) => Promise<unknown> }) {
  const [ref, setRef] = useState<Record<string, string>>({});
  return (
    <section className="space-y-4">
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <p className="text-sm text-muted">Due = delivered more than the hold period ago and not paid. Pay by bank transfer or Whish, then record it here with the reference.</p>
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Seller</th><th className="text-right">Due now</th><th className="text-right">In hold period</th><th className="text-right">Paid so far</th><th>Reference</th><th /></tr></thead>
          <tbody className="divide-y divide-line">
            {sellers.map((s) => (
              <tr key={s.id}>
                <td className="py-2">{s.name}</td>
                <td className="text-right font-semibold">{m(s.bal.due)}</td>
                <td className="text-right text-muted">{m(s.bal.pending)}</td>
                <td className="text-right text-muted">{m(s.bal.paid)}</td>
                <td><input value={ref[s.id] ?? ""} onChange={(e) => setRef({ ...ref, [s.id]: e.target.value })} placeholder="Transfer ref." className="w-32 rounded border border-line px-2 py-1 text-xs" /></td>
                <td className="text-right">{s.bal.due > 0 && <button onClick={() => run({ action: "payout", sellerId: s.id, subIds: s.bal.dueIds, adjIds: s.bal.adjIds ?? [], ref: ref[s.id] ?? "" })} className="rounded-lg bg-ink px-3 py-1 text-xs font-semibold text-white">Record payout</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <p className="font-semibold">Payouts made</p>
        {!payouts.length && <p className="mt-2 text-sm text-muted">None yet.</p>}
        <ul className="mt-2 divide-y divide-line text-sm">{payouts.map((p) => <li key={p.id} className="flex justify-between py-1.5"><span>{p.id} · {sellers.find((s) => s.id === p.sellerId)?.name} · {d(p.at)}{p.ref ? ` · ${p.ref}` : ""}</span><b>{m(p.amount)}</b></li>)}</ul>
      </div>
    </section>
  );
}

function Commission({ cfg, categories, run }: { cfg: MarketCfg; categories: string[]; run: (b: unknown, reload?: boolean) => Promise<unknown> }) {
  const [c, setC] = useState(cfg);
  const cats = [...new Set([...Object.keys(c.rates), ...categories])].sort();
  return (
    <section className="space-y-4 rounded-xl bg-white p-4 text-sm shadow-sm">
      <p className="text-muted">Commission is taken on the item price (not delivery). A fixed fee per seller parcel covers pick-up and packing.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cats.map((k) => (
          <label key={k} className="block"><span className="text-xs text-muted">{k}</span>
            <div className="flex items-center gap-1"><input type="number" step="0.5" value={c.rates[k] ?? c.defaultRate} onChange={(e) => setC({ ...c, rates: { ...c.rates, [k]: Number(e.target.value) } })} className="w-20 rounded border border-line px-2 py-1" />%</div>
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <label><span className="text-xs text-muted">Other categories %</span><input type="number" value={c.defaultRate} onChange={(e) => setC({ ...c, defaultRate: Number(e.target.value) })} className="block w-24 rounded border border-line px-2 py-1" /></label>
        <label><span className="text-xs text-muted">Fee per parcel $</span><input type="number" step="0.25" value={c.orderFee} onChange={(e) => setC({ ...c, orderFee: Number(e.target.value) })} className="block w-24 rounded border border-line px-2 py-1" /></label>
        <label><span className="text-xs text-muted">Return pick-up fee $</span><input type="number" step="0.5" value={c.returnFee} onChange={(e) => setC({ ...c, returnFee: Number(e.target.value) })} className="block w-24 rounded border border-line px-2 py-1" /></label>
        <label><span className="text-xs text-muted">Hold days</span><input type="number" value={c.holdDays} onChange={(e) => setC({ ...c, holdDays: Number(e.target.value) })} className="block w-24 rounded border border-line px-2 py-1" /></label>
        <label><span className="text-xs text-muted">Pilot rate %</span><input type="number" value={c.pilotRate} onChange={(e) => setC({ ...c, pilotRate: Number(e.target.value) })} className="block w-24 rounded border border-line px-2 py-1" /></label>
        <label><span className="text-xs text-muted">Pilot until</span><input type="date" value={c.pilotUntil} onChange={(e) => setC({ ...c, pilotUntil: e.target.value })} className="block rounded border border-line px-2 py-1" /></label>
      </div>
      <button onClick={() => run({ action: "cfg", rates: c.rates, defaultRate: c.defaultRate, orderFee: c.orderFee, holdDays: c.holdDays, returnFee: c.returnFee, pilotRate: c.pilotRate, pilotUntil: c.pilotUntil })} className="rounded-lg bg-ink px-4 py-2 font-semibold text-white">Save</button>
    </section>
  );
}

const REASON_LABEL: Record<string, string> = { changed_mind: "Changed mind", damaged: "Arrived damaged", wrong: "Wrong item", expired: "Expired / near expiry", faulty: "Faulty / not as described", not_received: "Not received" };
const DEFAULT_LIABLE: Record<string, "customer" | "seller" | "superyou"> = { changed_mind: "customer", damaged: "superyou", wrong: "seller", expired: "seller", faulty: "seller", not_received: "superyou" };

function Returns({ returns, name }: { returns: ReturnReq[]; name: (id: string) => string }) {
  const [msg, setMsg] = useState("");
  const [amt, setAmt] = useState<Record<string, string>>({});
  const [liable, setLiable] = useState<Record<string, "customer" | "seller" | "superyou">>({});
  const act = async (body: Record<string, unknown>) => {
    setMsg("");
    const r = await fetch("/api/admin/market/returns/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg(j.error ?? "Something went wrong");
    location.reload();
  };
  return (
    <section className="space-y-3">
      <p className="text-sm text-muted">Who pays: changed mind = the seller gives back their payout for the item (customer pays the pick-up fee); wrong, expired or faulty = the seller pays the full item price; damaged in delivery or not received = SuperYou pays. Money is taken from the seller&apos;s next payout.</p>
      {msg && <p className="rounded-lg bg-sale/10 p-3 text-sm text-sale">{msg}</p>}
      {!returns.length && <p className="rounded-xl bg-white p-6 text-center text-sm text-muted shadow-sm">No returns yet.</p>}
      {returns.map((r) => {
        const open = !["refunded", "rejected"].includes(r.status);
        const lb = liable[r.id] ?? DEFAULT_LIABLE[r.reason];
        return (
          <div key={r.id} className="rounded-xl bg-white p-4 text-sm shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold">{r.id} · <Link href={`/admin/orders/${r.orderId}/`} className="underline">{r.orderId}</Link> · {REASON_LABEL[r.reason]}</p>
              <span className="rounded-full bg-[#f2f2f2] px-2 py-0.5 text-xs font-semibold">{r.status}</span>
            </div>
            <ul className="mt-1 text-xs">{r.items.map((i, n) => <li key={n}>{i.qty}× {i.brand} {i.name} · ${(i.unitPrice * i.qty).toFixed(2)} · sold by {i.sellerId === "superyou" ? "SuperYou" : name(i.sellerId)}</li>)}</ul>
            <p className="mt-1 text-xs text-muted">{d(r.at)} · refund to {r.refundVia}{r.note ? ` · "${r.note}"` : ""}{r.hasPhoto ? " · " : ""}{r.hasPhoto && <a href={`/api/admin/market/returns/?photo=${r.id}`} target="_blank" rel="noreferrer" className="underline">photo</a>}</p>
            <p className="mt-1 text-xs">Suggested refund <b>${r.estimate.toFixed(2)}</b>{r.fee ? ` (after $${r.fee.toFixed(2)} pick-up fee)` : ""}{r.amount !== undefined ? ` · refunded $${r.amount.toFixed(2)} · paid by ${r.liable}` : ""}{r.decision ? ` · ${r.decision}` : ""}</p>
            {open && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {r.status === "requested" && <button onClick={() => act({ id: r.id, action: "approve" })} className="rounded-lg border border-ink px-3 py-1 text-xs font-semibold">Approve, arrange pick-up</button>}
                {(r.status === "requested" || r.status === "approved") && <button onClick={() => act({ id: r.id, action: "collected" })} className="rounded-lg border border-ink px-3 py-1 text-xs font-semibold">Collected</button>}
                <span className="text-xs">Refund $<input value={amt[r.id] ?? r.estimate.toFixed(2)} onChange={(e) => setAmt({ ...amt, [r.id]: e.target.value })} className="w-16 rounded border border-line px-1 py-0.5" /></span>
                <select value={lb} onChange={(e) => setLiable({ ...liable, [r.id]: e.target.value as typeof lb })} className="rounded border border-line px-1 py-0.5 text-xs"><option value="customer">Changed mind (seller returns payout)</option><option value="seller">Seller&apos;s fault (seller pays)</option><option value="superyou">Our fault (SuperYou pays)</option></select>
                <button onClick={() => confirm(`Refund $${amt[r.id] ?? r.estimate.toFixed(2)} to the customer?`) && act({ id: r.id, action: "refund", amount: Number(amt[r.id] ?? r.estimate), liable: lb })} className="rounded-lg bg-ink px-3 py-1 text-xs font-semibold text-white">Refund</button>
                <button onClick={() => { const note = prompt("Why is it not accepted? (the customer sees this)") ?? ""; if (note) act({ id: r.id, action: "reject", note }); }} className="text-xs text-sale underline">Reject</button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Layer 2: what each type of product allows (shown on product pages, applied to return requests). */
function Rules({ cfg, categories, run }: { cfg: MarketCfg; categories: string[]; run: (b: unknown, reload?: boolean) => Promise<unknown> }) {
  const cats = [...new Set([...Object.keys(DEFAULT_PRODUCT_RULES), ...categories])].sort();
  const [r, setR] = useState<Record<string, ProductRule>>(Object.fromEntries(cats.map((c) => [c, ruleFor(cfg.productRules, c)])));
  return (
    <section className="space-y-4">
      <div className="rounded-xl bg-white p-4 text-sm shadow-sm">
        <p className="font-semibold">The three layers on every product page</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
          <li><b className="text-ink">SuperYou promise</b>, the same for every seller: {PLATFORM_PROMISE.map((x) => x.title).join(" · ")}.</li>
          <li><b className="text-ink">This product</b>: set below by type of product (what can be returned once opened, care notes).</li>
          <li><b className="text-ink">This offer</b>: set by each seller (price, expiry, ships from, preparation time, and a longer return window or a warranty if they offer one; never less than the SuperYou promise).</li>
        </ol>
      </div>
      <div className="overflow-x-auto rounded-xl bg-white p-4 shadow-sm">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Type of product</th><th>Change-of-mind returns</th><th>Seller warranty</th><th>Note shown on the product page</th></tr></thead>
          <tbody className="divide-y divide-line">
            {cats.map((c) => (
              <tr key={c}>
                <td className="py-2 font-semibold">{c}</td>
                <td><select value={r[c].returns} onChange={(e) => setR({ ...r, [c]: { ...r[c], returns: e.target.value as ProductRule["returns"] } })} title={RETURN_RULE_TEXT[r[c].returns]} className="rounded border border-line px-1 py-1 text-xs"><option value="unopened">Unopened, unused</option><option value="sealed">Seal intact only</option><option value="none">Not returnable (unless faulty)</option></select></td>
                <td className="text-center"><input type="checkbox" checked={!!r[c].warranty} onChange={(e) => setR({ ...r, [c]: { ...r[c], warranty: e.target.checked } })} /></td>
                <td><input value={r[c].note} onChange={(e) => setR({ ...r, [c]: { ...r[c], note: e.target.value } })} className="w-full rounded border border-line px-2 py-1 text-xs" /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={() => run({ action: "rules", rules: r })} className="mt-3 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Save</button>
      </div>
    </section>
  );
}

/** The home page banner (marketplace copy): a short line with a link, optionally until a date. */
function BannerEdit({ cfg, run }: { cfg: MarketCfg; run: (b: unknown, reload?: boolean) => Promise<unknown> }) {
  const [b, setB] = useState({ title: "", text: "", href: "", button: "", until: "", ...cfg.banner });
  const f = (k: keyof typeof b, ph: string, w = "w-full") => <input value={b[k] ?? ""} onChange={(e) => setB({ ...b, [k]: e.target.value })} placeholder={ph} className={`${w} rounded-lg border border-line px-3 py-2`} />;
  return (
    <div className="col-span-2 space-y-2 rounded-xl bg-white p-4 text-sm shadow-sm md:col-span-3">
      <p className="font-semibold">Home page banner</p>
      <p className="text-xs text-muted">Shown under the search on the marketplace home page. Leave the title empty to hide it.</p>
      {f("title", "Title, e.g. Winter skincare week: up to 30% off")}
      {f("text", "Line under the title (optional)")}
      <div className="flex flex-wrap gap-2">{f("href", "Link, e.g. /shop/skincare/", "min-w-0 flex-1")}{f("button", "Button text", "w-40")}<input type="date" value={b.until ?? ""} onChange={(e) => setB({ ...b, until: e.target.value })} className="rounded-lg border border-line px-3 py-2" title="Hide after this day (optional)" /></div>
      <button onClick={() => run({ action: "banner", banner: b.title.trim() ? b : null })} className="rounded-lg bg-ink px-4 py-2 font-semibold text-white">Save banner</button>
    </div>
  );
}

/** New products sellers asked for: approve to add the product (SuperYou not stocking it) with the seller's offer. */
function Requests({ requests, name, categories, run }: { requests: ProductRequest[]; name: (id: string) => string; categories: string[]; run: (b: unknown, reload?: boolean) => Promise<unknown> }) {
  const [cat, setCat] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<Record<string, string>>({});
  if (!requests.length) return <p className="rounded-xl bg-white p-4 text-sm text-muted shadow-sm">No product requests yet. Sellers send them from Seller Central → Inventory.</p>;
  return (
    <ul className="space-y-3">
      {requests.map((r) => (
        <li key={r.id} className="rounded-xl bg-white p-4 text-sm shadow-sm">
          <div className="flex flex-wrap items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {r.image && <img src={r.image} alt="" className="h-16 w-16 rounded border border-line object-contain" />}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{r.brand} {r.name} {r.size}</p>
              <p className="text-xs text-muted">{name(r.sellerId)} · {d(r.at)} · barcode {r.barcode} · {r.category} · ${r.price.toFixed(2)} · stock {r.stock}{r.link ? <> · <a href={r.link} target="_blank" rel="noreferrer" className="underline">brand page</a></> : null}</p>
              {r.description && <p className="mt-1 text-xs">{r.description}</p>}
              {r.note && <p className="mt-1 text-xs text-muted">Note: {r.note}</p>}
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === "new" ? "bg-[#fff7e6]" : r.status === "approved" ? "bg-[#ecfdf3] text-[#046c4e]" : "bg-[#f2f2f2] text-muted"}`}>{r.status}</span>
          </div>
          {r.status === "new" && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select value={cat[r.id] ?? (categories.includes(r.category) ? r.category : "")} onChange={(e) => setCat({ ...cat, [r.id]: e.target.value })} className="rounded-lg border border-line px-2 py-1.5"><option value="">Category…</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
              <input value={reply[r.id] ?? ""} onChange={(e) => setReply({ ...reply, [r.id]: e.target.value })} placeholder="Note to the seller (optional)" className="min-w-0 flex-1 rounded-lg border border-line px-3 py-1.5" />
              <button onClick={() => run({ action: "request", id: r.id, approve: true, category: cat[r.id] ?? r.category, reply: reply[r.id] })} className="rounded-lg bg-ink px-3 py-1.5 font-semibold text-white">Add product</button>
              <button onClick={() => run({ action: "request", id: r.id, approve: false, reply: reply[r.id] })} className="rounded-lg border border-line px-3 py-1.5">Decline</button>
            </div>
          )}
          {r.productId && <p className="mt-2 text-xs">Added: <Link href={`/admin/products/${r.productId}/`} className="underline">edit the product (photos, description)</Link></p>}
        </li>
      ))}
    </ul>
  );
}

/** Customer questions nobody has answered yet: answer as SuperYou, or hide. */
function AdminQuestions({ items, run }: { items: AQ[]; run: (b: unknown, reload?: boolean) => Promise<unknown> }) {
  const [a, setA] = useState<Record<string, string>>({});
  if (!items.length) return <p className="rounded-xl bg-white p-4 text-sm text-muted shadow-sm">No unanswered questions. Sellers answer in Seller Central; you can answer or hide any question here.</p>;
  return (
    <ul className="space-y-3">
      {items.map((q) => (
        <li key={q.id} className="rounded-xl bg-white p-4 text-sm shadow-sm">
          <p className="text-xs text-muted"><Link href={`/products/${q.slug}/#questions`} className="underline">{q.product}</Link> · {d(q.at)}</p>
          <p className="mt-1 font-semibold">{q.q}</p>
          <div className="mt-2 flex gap-2"><input value={a[q.id] ?? ""} onChange={(e) => setA({ ...a, [q.id]: e.target.value })} placeholder="Answer as SuperYou" className="min-w-0 flex-1 rounded-lg border border-line px-3 py-1.5" /><button onClick={() => run({ action: "answer", productId: q.productId, qid: q.id, a: a[q.id] ?? "" })} className="rounded-lg bg-ink px-3 font-semibold text-white">Answer</button><button onClick={() => run({ action: "hideq", productId: q.productId, qid: q.id })} className="rounded-lg border border-line px-3">Hide</button></div>
        </li>
      ))}
    </ul>
  );
}

/** Conversations with sellers. */
function AdminMessages({ threads, run }: { threads: AThread[]; run: (b: unknown, reload?: boolean) => Promise<unknown> }) {
  const [open, setOpen] = useState(threads[0]?.sellerId ?? "");
  const [text, setText] = useState("");
  const t = threads.find((x) => x.sellerId === open);
  if (!threads.length) return <p className="rounded-xl bg-white p-4 text-sm text-muted shadow-sm">No messages yet. Sellers write from Seller Central → Messages.</p>;
  return (
    <div className="grid gap-3 md:grid-cols-[220px_1fr]">
      <ul className="rounded-xl bg-white p-2 text-sm shadow-sm">{threads.map((x) => <li key={x.sellerId}><button onClick={() => { setOpen(x.sellerId); if (x.unread) void run({ action: "readmsg", sellerId: x.sellerId }, false); }} className={`w-full rounded px-2 py-1.5 text-left ${open === x.sellerId ? "bg-brand-50 font-semibold" : ""}`}>{x.seller}{x.unread ? <span className="ms-1 rounded-full bg-[#f5a524] px-1.5 text-xs font-bold">{x.unread}</span> : null}</button></li>)}</ul>
      {t && (
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <div className="max-h-96 space-y-2 overflow-y-auto">{t.msgs.map((m2, i) => <div key={i} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m2.from === "superyou" ? "ms-auto bg-[#e7f4f5]" : "bg-[#f6f6f6]"}`}><p className="whitespace-pre-wrap">{m2.text}</p><p className="text-[10px] text-muted">{m2.from === "superyou" ? "SuperYou" : t.seller} · {d(m2.at)}</p></div>)}</div>
          <div className="mt-3 flex gap-2"><textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={`Reply to ${t.seller}`} className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm" /><button onClick={() => text.trim() && run({ action: "message", sellerId: t.sellerId, text: text.trim() })} className="rounded-lg bg-ink px-4 font-semibold text-white">Send</button></div>
        </div>
      )}
    </div>
  );
}
