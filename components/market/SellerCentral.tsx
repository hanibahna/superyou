"use client";

import Link from "next/link";
import { useState } from "react";
import type { Adjustment, Payout, SellerProfile, SubOrder } from "@/lib/market";
import { call, Inventory, type Off } from "./SellerInventory";
import { Messages, Notifications, PasswordBox, Questions, RequestProduct, StatementCsv, type Note, type SellerMsg, type SellerQ, type SellerReq } from "./SellerExtras";

type Extras = { questions: SellerQ[]; msgs: SellerMsg[]; notes: Note[]; openQs: number; newMsgs: number; hasAccount: boolean; requests: SellerReq[] };

export type Tab = "dashboard" | "orders" | "inventory" | "pricing" | "payments" | "performance" | "questions" | "messages" | "settings" | "setup";
type Stats = {
  sales: { today: number; d7: number; d30: number; units30: number; orders30: number };
  open: number; ready: number;
  chart: { day: string; sales: number; orders: number }[];
  listings: { listed: number; soldOut: number; best: number; active: number; bestPct: number };
  notBest: { productId: string; name: string; brand: string; mine: number; lowest: number; by: string }[];
  health: { onTimePct: number; cancelPct: number; returnPct: number; late: number; orders: number; status: string };
  balance: { due: number; pending: number; paid: number; nextPayout: string };
  holdDays: number;
};
type SellerView = { id: string; name: string; slug: string; kind: string; area: string; city: string; about: string; pickup: string; phone: string; email: string; prepHours: number; terms: { returnDays: number; warrantyMonths: number }; status: "draft" | "pending" | "active" | "paused"; demo: boolean; profile: SellerProfile };

const m = (n: number) => `$${n.toFixed(2)}`;
const d = (s?: string) => (s ? new Date(s).toLocaleString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const STATUS: Record<SubOrder["status"], [string, string]> = {
  new: ["To prepare", "bg-[#fff7e6] text-[#92400e]"], ready: ["Ready for pick-up", "bg-[#eef2ff] text-[#312e81]"], picked: ["Picked up", "bg-[#f2f2f2] text-ink"],
  delivered: ["Delivered", "bg-[#ecfdf3] text-[#046c4e]"], cancelled: ["Cancelled", "bg-[#f2f2f2] text-muted"], returned: ["Returned", "bg-[#f2f2f2] text-muted"],
};
const NAV: [Tab, string][] = [["dashboard", "Dashboard"], ["orders", "Orders"], ["inventory", "Inventory"], ["pricing", "Pricing"], ["payments", "Payments"], ["performance", "Account health"], ["questions", "Questions"], ["messages", "Messages"], ["settings", "Settings"]];
const card = "rounded-xl border border-[#d5d9d9] bg-white p-4 shadow-[0_1px_2px_rgba(15,17,17,.08)]";

export function SellerCentral({ tab, seller, cfg, stats, subs, offers, payouts, adjustments, categories, extras }: { extras: Extras; tab: Tab; seller: SellerView; cfg: { holdDays: number; orderFee: number; rates: Record<string, number>; defaultRate: number }; stats: Stats; subs: (SubOrder & { label: string })[]; offers: Off[]; payouts: Payout[]; adjustments: Adjustment[]; categories: string[] }) {
  const [err, setErr] = useState("");
  const run = async (body: unknown) => { setErr(""); try { await call(body); location.reload(); } catch (e) { setErr((e as Error).message); } };
  const live = seller.status === "active";
  return (
    <div className="min-h-[70vh] bg-[#f2f4f4]">
      {/* Seller Central bar */}
      <div className="bg-[#002f36] text-white">
        <div className="container-x flex h-12 items-center gap-3 text-sm">
          <Link href="/seller/" className="font-black tracking-[0.15em]">SUPERYOU <span className="font-semibold tracking-normal text-[#7fdbca]">seller central</span></Link>
          <span className="hidden truncate text-white/70 md:inline">· {seller.name}</span>
          <span className={`ms-auto rounded-full px-2 py-0.5 text-xs font-semibold ${live ? "bg-[#067d62]" : seller.status === "pending" ? "bg-[#b7791f]" : "bg-white/20"}`}>{live ? "Live" : seller.status === "pending" ? "Under review" : seller.status === "draft" ? "Set-up" : "Paused"}</span>
          <Link href={`/sellers/${seller.slug}/`} className="hidden text-white/80 hover:underline sm:inline">Your shop page</Link>
          <button onClick={async () => { await fetch("/api/seller/login/", { method: "DELETE" }); location.href = "/sell/"; }} className="text-white/80 hover:underline">Sign out</button>
        </div>
        <nav className="border-t border-white/10 bg-[#00464f]">
          <div className="container-x no-scrollbar flex gap-1 overflow-x-auto whitespace-nowrap text-sm">
            {(seller.status === "active" || seller.status === "paused" ? NAV : [["setup", "Set up your account"] as [Tab, string], ...NAV]).map(([k, l]) => (
              <Link key={k} href={`/seller/?tab=${k}`} className={`px-3 py-2.5 ${tab === k ? "border-b-2 border-[#7fdbca] font-semibold" : "text-white/80 hover:text-white"}`}>{l}{(k === "orders" ? stats.open : k === "questions" ? extras.openQs : k === "messages" ? extras.newMsgs : 0) ? <span className="ms-1 rounded-full bg-[#f5a524] px-1.5 text-xs font-bold text-ink">{k === "orders" ? stats.open : k === "questions" ? extras.openQs : extras.newMsgs}</span> : null}</Link>
            ))}
          </div>
        </nav>
      </div>

      <div className="container-x space-y-4 py-5">
        {seller.demo && <p className="rounded-lg bg-[#fff7e6] p-3 text-sm text-[#92400e]">Demo seller for testing the marketplace.</p>}
        {seller.status === "draft" && tab !== "setup" && <Notice tone="warn">Finish <Link href="/seller/?tab=setup" className="font-semibold underline">setting up your account</Link> and send it for review. You can add products already; they go live once approved.</Notice>}
        {seller.status === "pending" && <Notice tone="info">Your account is under review (usually 2 working days). You can add products and prices now; they show to customers as soon as you&apos;re approved.</Notice>}
        {seller.status === "paused" && <Notice tone="warn">Your listings are paused by SuperYou. Contact the team.</Notice>}
        {err && <p className="rounded-lg bg-sale/10 p-3 text-sm text-sale">{err}</p>}

        {tab === "dashboard" && <><Notifications notes={extras.notes} /><Dashboard stats={stats} subs={subs} live={live} /></>}
        {tab === "orders" && <Orders subs={subs} run={run} />}
        {tab === "inventory" && <><Inventory offers={offers} run={run} setErr={setErr} /><RequestProduct categories={categories} mine={extras.requests} /></>}
        {tab === "pricing" && <Pricing stats={stats} run={run} />}
        {tab === "payments" && <Payments stats={stats} subs={subs} payouts={payouts} adjustments={adjustments} cfg={cfg} />}
        {tab === "performance" && <Health stats={stats} prepHours={seller.prepHours} />}
        {tab === "questions" && <Questions items={extras.questions} />}
        {tab === "messages" && <Messages msgs={extras.msgs} />}
        {tab === "settings" && <><Settings seller={seller} run={run} /><PasswordBox hasAccount={extras.hasAccount} /></>}
        {tab === "setup" && <Setup seller={seller} categories={categories} setErr={setErr} />}
      </div>
    </div>
  );
}

function Notice({ tone, children }: { tone: "warn" | "info"; children: React.ReactNode }) {
  return <p className={`rounded-lg border p-3 text-sm ${tone === "warn" ? "border-[#f5a524] bg-[#fffaf0]" : "border-[#007185]/40 bg-[#f0f9fa]"}`}>{children}</p>;
}

function Dashboard({ stats, subs, live }: { stats: Stats; subs: (SubOrder & { label: string })[]; live: boolean }) {
  const max = Math.max(1, ...stats.chart.map((c) => c.sales));
  const healthTone = stats.health.status === "Good" ? "text-[#067d62]" : stats.health.status === "Fair" ? "text-[#b7791f]" : "text-sale";
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Widget title="Sales today" value={m(stats.sales.today)} sub={`7 days ${m(stats.sales.d7)} · 30 days ${m(stats.sales.d30)}`} />
        <Widget title="Open orders" value={String(stats.open)} sub={stats.ready ? `${stats.ready} waiting for pick-up` : "to pack and mark ready"} href="/seller/?tab=orders" alert={stats.open > 0} />
        <Widget title="Balance" value={m(stats.balance.due + stats.balance.pending)} sub={`${m(stats.balance.due)} in the next payout (${stats.balance.nextPayout})`} href="/seller/?tab=payments" />
        <Widget title="Account health" value={stats.health.status} valueClass={healthTone} sub={`${stats.health.onTimePct}% ready on time`} href="/seller/?tab=performance" />
      </div>
      <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
        <section className={card}>
          <div className="flex items-baseline justify-between"><h2 className="font-bold">Sales, last 14 days</h2><p className="text-xs text-muted">{stats.sales.orders30} orders · {stats.sales.units30} units in 30 days</p></div>
          <div className="mt-4 flex h-40 items-end gap-1.5">
            {stats.chart.map((c) => (
              <div key={c.day} className="group flex h-full flex-1 flex-col justify-end" title={`${c.day}: ${m(c.sales)} · ${c.orders} orders`}>
                <div className="rounded-t bg-[#007185] transition group-hover:bg-[#00464f]" style={{ height: `${Math.max(c.sales ? 4 : 1, (c.sales / max) * 100)}%`, opacity: c.sales ? 1 : 0.25 }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-1.5 text-[10px] text-muted">{stats.chart.map((c, i) => <span key={c.day} className="flex-1 text-center">{i % 2 === 1 ? c.day.slice(3) : ""}</span>)}</div>
        </section>
        <section className={card}>
          <h2 className="font-bold">Listings</h2>
          <dl className="mt-2 space-y-2 text-sm">
            <Line k="Active offers" v={String(stats.listings.active)} />
            <Line k="Sold out" v={String(stats.listings.soldOut)} warn={stats.listings.soldOut > 0} />
            <Line k="Lowest price (shown first)" v={`${stats.listings.best} of ${stats.listings.active} · ${stats.listings.bestPct}%`} />
            <Line k="Another seller is cheaper" v={String(stats.notBest.length)} warn={stats.notBest.length > 0} href="/seller/?tab=pricing" />
          </dl>
          {!live && <p className="mt-3 text-xs text-muted">Offers show to customers once your account is approved.</p>}
          <div className="mt-3 flex gap-2"><Link href="/seller/?tab=inventory" className="rounded-lg bg-[#ffd814] px-3 py-1.5 text-xs font-semibold">Add products</Link><Link href="/seller/?tab=pricing" className="rounded-lg border border-[#d5d9d9] px-3 py-1.5 text-xs font-semibold">Check prices</Link></div>
        </section>
      </div>
      <section className={card}>
        <div className="flex items-baseline justify-between"><h2 className="font-bold">Recent orders</h2><Link href="/seller/?tab=orders" className="text-sm text-[#007185] hover:underline">All orders</Link></div>
        {!subs.length ? <p className="mt-2 text-sm text-muted">No orders yet.</p> : (
          <table className="mt-2 w-full text-sm">
            <tbody className="divide-y divide-line">{subs.slice(0, 6).map((s) => <tr key={s.id}><td className="py-1.5 font-mono text-xs">{s.id}</td><td className="text-xs text-muted">{d(s.createdAt)}</td><td className="hidden truncate text-xs sm:table-cell">{s.lines.map((l) => `${l.qty}× ${l.name}`).join(", ").slice(0, 60)}</td><td className="text-right font-semibold">{m(s.gross)}</td><td className="text-right"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[s.status][1]}`}>{STATUS[s.status][0]}</span></td></tr>)}</tbody>
          </table>
        )}
      </section>
    </>
  );
}

function Widget({ title, value, sub, href, alert, valueClass = "" }: { title: string; value: string; sub?: string; href?: string; alert?: boolean; valueClass?: string }) {
  const body = (
    <div className={`${card} h-full ${alert ? "border-[#f5a524]" : ""}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
      <p className={`mt-1 text-2xl font-bold ${valueClass}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
  return href ? <Link href={href} className="block hover:opacity-90">{body}</Link> : body;
}
function Line({ k, v, warn, href }: { k: string; v: string; warn?: boolean; href?: string }) {
  const val = <dd className={`font-semibold ${warn ? "text-sale" : ""}`}>{v}</dd>;
  return <div className="flex justify-between gap-3"><dt className="text-muted">{k}</dt>{href ? <Link href={href} className="hover:underline">{val}</Link> : val}</div>;
}

function Orders({ subs, run }: { subs: (SubOrder & { label: string })[]; run: (b: unknown) => Promise<void> }) {
  const [f, setF] = useState<"all" | "new" | "ready" | "done">("new");
  const list = subs.filter((s) => f === "all" || (f === "new" ? s.status === "new" : f === "ready" ? s.status === "ready" || s.status === "picked" : ["delivered", "cancelled", "returned"].includes(s.status)));
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-2 text-sm">
        {([["new", "To prepare"], ["ready", "Ready / picked up"], ["done", "Completed"], ["all", "All"]] as const).map(([k, l]) => <button key={k} onClick={() => setF(k)} className={`rounded-full px-3 py-1 ${f === k ? "bg-[#002f36] text-white" : "border border-[#d5d9d9] bg-white"}`}>{l} ({subs.filter((s) => k === "all" || (k === "new" ? s.status === "new" : k === "ready" ? s.status === "ready" || s.status === "picked" : ["delivered", "cancelled", "returned"].includes(s.status))).length})</button>)}
      </div>
      {!list.length && <p className={`${card} text-center text-sm text-muted`}>Nothing here.</p>}
      {list.map((s) => (
        <div key={s.id} className={`${card} text-sm`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{s.id} <span className="font-normal text-muted">· {d(s.createdAt)} · to {s.customerArea}{s.test ? " · test order" : ""}</span></p>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[s.status][1]}`}>{STATUS[s.status][0]}</span>
          </div>
          <ul className="mt-2 space-y-1">{s.lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span>{l.qty}× {l.brand} {l.name}</span><span>{m(l.lineTotal)}</span></li>)}</ul>
          <p className="mt-2 text-xs text-muted">Sale {m(s.gross)} − commission {m(s.commission)} − parcel fee {m(s.fee)} = <b className="text-ink">you get {m(s.net)}</b></p>
          {s.status === "new" && (
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={s.label} target="_blank" rel="noreferrer" className="rounded-lg border border-[#d5d9d9] bg-white px-3 py-1.5 text-xs font-semibold">Print label</a>
              <button onClick={() => run({ action: "ready", subId: s.id })} className="rounded-lg bg-[#ffd814] px-3 py-1.5 text-xs font-semibold">Packed, ready for pick-up</button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function Pricing({ stats, run }: { stats: Stats; run: (b: unknown) => Promise<void> }) {
  return (
    <section className={card}>
      <h2 className="font-bold">Price check</h2>
      <p className="text-sm text-muted">Shoppers get the lowest in-stock price first. You have the lowest price on <b className="text-ink">{stats.listings.best} of {stats.listings.active}</b> active offers ({stats.listings.bestPct}%).</p>
      {!stats.notBest.length ? <p className="mt-4 text-sm font-semibold text-[#067d62]">✓ You have the lowest price on all your offers.</p> : (
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Product</th><th className="text-right">Your price</th><th className="text-right">Lowest</th><th /></tr></thead>
          <tbody className="divide-y divide-line">
            {stats.notBest.map((x) => (
              <tr key={x.productId}>
                <td className="py-2">{x.brand} {x.name}<span className="block text-xs text-muted">lowest by {x.by}</span></td>
                <td className="text-right">{m(x.mine)}</td>
                <td className="text-right font-semibold">{m(x.lowest)}</td>
                <td className="text-right"><button onClick={() => run({ action: "match", productId: x.productId, price: x.lowest })} className="rounded-lg border border-[#d5d9d9] bg-white px-2 py-1 text-xs font-semibold">Match {m(x.lowest)}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Payments({ stats, subs, payouts, adjustments, cfg }: { stats: Stats; subs: (SubOrder & { label: string })[]; payouts: Payout[]; adjustments: Adjustment[]; cfg: { holdDays: number; orderFee: number; rates: Record<string, number>; defaultRate: number } }) {
  const rates = [...new Set(Object.values(cfg.rates))].sort((a, b) => a - b);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Widget title="Next payout" value={m(stats.balance.due)} sub={`Paid ${stats.balance.nextPayout} by transfer`} />
        <Widget title="In the returns window" value={m(stats.balance.pending)} sub={`Becomes payable ${stats.holdDays} days after delivery`} />
        <Widget title="Paid to you so far" value={m(stats.balance.paid)} />
      </div>
      <section className={`${card} overflow-x-auto`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-bold">Statement</h2><StatementCsv subs={subs} adjustments={adjustments} /></div>
        <table className="mt-2 w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Order</th><th>Status</th><th className="text-right">Sale</th><th className="text-right">Commission</th><th className="text-right">Fee</th><th className="text-right">You get</th><th>Payable</th></tr></thead>
          <tbody className="divide-y divide-line">
            {subs.filter((s) => s.status !== "cancelled").map((s) => <tr key={s.id}><td className="py-1.5 font-mono text-xs">{s.id}</td><td className="text-xs">{STATUS[s.status][0]}</td><td className="text-right">{m(s.gross)}</td><td className="text-right">{m(s.commission)}</td><td className="text-right">{m(s.fee)}</td><td className="text-right font-semibold">{m(s.net)}</td><td className="text-xs">{s.payoutId ? `Paid (${s.payoutId})` : s.payableAt ? d(s.payableAt) : "After delivery"}</td></tr>)}
            {!subs.length && <tr><td colSpan={7} className="py-4 text-center text-muted">No sales yet.</td></tr>}
          </tbody>
        </table>
      </section>
      {adjustments.length > 0 && (
        <section className={`${card} text-sm`}>
          <h2 className="font-bold">Returns and adjustments</h2>
          <ul className="mt-2 divide-y divide-line">{adjustments.map((a) => <li key={a.id} className="flex justify-between gap-3 py-1.5"><span>{d(a.at)} · {a.reason}{a.payoutId ? ` · settled in ${a.payoutId}` : " · taken from your next payout"}</span><b className={a.amount < 0 ? "text-sale" : ""}>{m(a.amount)}</b></li>)}</ul>
        </section>
      )}
      <section className={`${card} text-sm`}>
        <h2 className="font-bold">Payouts</h2>
        {!payouts.length ? <p className="mt-1 text-muted">None yet.</p> : <ul className="mt-2 divide-y divide-line">{payouts.map((p) => <li key={p.id} className="flex justify-between py-1.5"><span>{p.id} · {d(p.at)}{p.ref ? ` · ref ${p.ref}` : ""}</span><b>{m(p.amount)}</b></li>)}</ul>}
        <p className="mt-3 text-xs text-muted"><Link href="/policies/seller-agreement/" className="underline">Seller Agreement</Link> · Fees: commission {rates.length > 1 ? `${rates[0]}–${rates[rates.length - 1]}%` : `${rates[0] ?? cfg.defaultRate}%`} of the item price by category, plus {m(cfg.orderFee)} per parcel. No monthly fee.</p>
      </section>
    </div>
  );
}

function Health({ stats, prepHours }: { stats: Stats; prepHours: number }) {
  const h = stats.health;
  const rows: [string, string, string, boolean][] = [
    ["Ready on time", `${h.onTimePct}%`, `Parcels marked ready within your ${prepHours} hours. Target: 90% or more.`, h.onTimePct >= 90],
    ["Late right now", String(h.late), "Orders older than your preparation time and not ready yet. Target: 0.", h.late === 0],
    ["Cancellations by seller", `${h.cancelPct}%`, "Orders cancelled because of stock. Target: under 2.5%.", h.cancelPct <= 2.5],
    ["Returns", `${h.returnPct}%`, "Orders with a return, any reason. Target: under 5%.", h.returnPct <= 5],
  ];
  return (
    <section className={card}>
      <div className="flex items-baseline justify-between"><h2 className="font-bold">Account health</h2><p className={`text-lg font-bold ${h.status === "Good" ? "text-[#067d62]" : h.status === "Fair" ? "text-[#b7791f]" : "text-sale"}`}>{h.status}</p></div>
      <p className="text-sm text-muted">Based on {h.orders} order{h.orders === 1 ? "" : "s"}. Sellers who stay healthy keep their offers first in line.</p>
      <ul className="mt-3 divide-y divide-line">
        {rows.map(([k, v, why, ok]) => <li key={k} className="flex items-start justify-between gap-4 py-3 text-sm"><span><b>{k}</b><span className="block text-xs text-muted">{why}</span></span><span className={`shrink-0 text-lg font-bold ${ok ? "text-[#067d62]" : "text-sale"}`}>{v}</span></li>)}
      </ul>
    </section>
  );
}

const inp = "mt-1 w-full rounded-lg border border-[#a6a6a6] bg-white px-3 py-2 text-sm outline-none focus:border-[#e77600] focus:ring-2 focus:ring-[#e77600]/30";

function Settings({ seller, run }: { seller: SellerView; run: (b: unknown) => Promise<void> }) {
  const [f, setF] = useState({ name: seller.name, about: seller.about, area: seller.area, city: seller.city, pickup: seller.pickup, phone: seller.phone, prepHours: String(seller.prepHours), returnDays: String(seller.terms.returnDays), warrantyMonths: String(seller.terms.warrantyMonths) });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <section className={`${card} max-w-2xl space-y-3`}>
      <h2 className="font-bold">Store settings</h2>
      <label className="block text-sm font-semibold">Store name (shown to customers)<input value={f.name} onChange={set("name")} className={inp} /></label>
      <label className="block text-sm font-semibold">About your store<textarea value={f.about} onChange={set("about")} rows={3} className={inp} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">Area (shown)<input value={f.area} onChange={set("area")} className={inp} /></label>
        <label className="text-sm font-semibold">City<input value={f.city} onChange={set("city")} className={inp} /></label>
      </div>
      <label className="block text-sm font-semibold">Pick-up address (for our driver)<input value={f.pickup} onChange={set("pickup")} className={inp} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">Phone<input value={f.phone} onChange={set("phone")} className={inp} /></label>
        <label className="text-sm font-semibold">Preparation time (hours)<input value={f.prepHours} onChange={set("prepHours")} inputMode="numeric" className={inp} /></label>
      </div>
      <div className="rounded-lg border border-line p-3">
        <p className="text-sm font-semibold">Your offer terms</p>
        <p className="text-xs text-muted">What every customer gets from SuperYou stays the same (genuine products, 10-day returns, the SuperYou Guarantee). You can offer more on all your products here, or per product in Inventory.</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="text-sm font-semibold">Return window<select value={f.returnDays} onChange={set("returnDays")} className={inp}><option value="10">10 days (SuperYou minimum)</option><option value="14">14 days</option><option value="30">30 days</option></select></label>
          <label className="text-sm font-semibold">Warranty (months, devices)<input value={f.warrantyMonths} onChange={set("warrantyMonths")} inputMode="numeric" className={inp} /></label>
        </div>
      </div>
      <button onClick={() => run({ action: "profile", name: f.name, about: f.about, area: f.area, city: f.city, pickup: f.pickup, phone: f.phone, prepHours: Math.max(1, Math.min(96, Math.round(Number(f.prepHours) || 24))), terms: { returnDays: Math.max(10, Number(f.returnDays) || 10), warrantyMonths: Math.max(0, Math.min(36, Math.round(Number(f.warrantyMonths) || 0))) } })} className="rounded-lg bg-[#ffd814] px-5 py-2 text-sm font-semibold">Save</button>
      <p className="text-xs text-muted">Company, payout and documents: <Link href="/seller/?tab=setup" className="text-[#007185] hover:underline">Account set-up</Link>.</p>
    </section>
  );
}

const CATS = ["Skincare", "Suncare", "Make-up", "Hair", "Body", "Fragrance", "Baby & mom", "Supplements", "Sports nutrition", "Health & medical", "Oral care", "Men"];
const read = (file: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(file); });

/** Set up your account: 4 steps, then send for review. */
function Setup({ seller, setErr }: { seller: SellerView; categories: string[]; setErr: (s: string) => void }) {
  const p = seller.profile;
  const [step, setStep] = useState(!p.legalName ? 0 : !seller.pickup ? 1 : !p.payout ? 2 : !(p.docs?.length) ? 3 : 4);
  const [f, setF] = useState({
    legalName: p.legalName ?? "", licence: p.licence ?? "", vat: p.vat ?? "", contact: p.contact ?? "", address: p.address ?? "",
    pickup: seller.pickup, area: seller.area, prepHours: String(seller.prepHours), about: seller.about, catalogueSize: p.catalogueSize ?? "",
    method: p.payout?.method ?? "bank", bank: p.payout?.bank ?? "", holder: p.payout?.holder ?? "", account: p.payout?.account ?? "", whish: p.payout?.whish ?? "",
  });
  const [cats, setCats] = useState<string[]>(p.categories ?? []);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(seller.status !== "draft");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (body: unknown, next: number) => {
    setErr(""); setBusy(true);
    try { await call(body); setStep(next); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const steps = ["Business", "Store & pick-up", "Payout", "Documents", "Review"];
  if (done) return (
    <section className={`${card} max-w-2xl`}>
      <h2 className="font-bold">{seller.status === "active" ? "Your account is live" : "Sent for review"}</h2>
      <p className="mt-1 text-sm text-muted">{seller.status === "active" ? "Your offers show to customers. Keep prices and stock up to date in Inventory." : "We'll check your details and documents, usually within 2 working days. Meanwhile, add your products in Inventory."}</p>
      <Link href="/seller/?tab=inventory" className="mt-3 inline-block rounded-lg bg-[#ffd814] px-4 py-2 text-sm font-semibold">Go to Inventory</Link>
    </section>
  );
  return (
    <section className={`${card} max-w-3xl`}>
      <h2 className="text-lg font-bold">Set up your account</h2>
      <ol className="mt-3 flex flex-wrap gap-2 text-xs">
        {steps.map((s, i) => <li key={s}><button onClick={() => setStep(i)} className={`rounded-full px-3 py-1 ${i === step ? "bg-[#002f36] text-white" : i < step ? "bg-[#e6f4f1] text-[#067d62]" : "bg-[#f2f2f2] text-muted"}`}>{i < step ? "✓ " : `${i + 1}. `}{s}</button></li>)}
      </ol>
      <div className="mt-4 space-y-3">
        {step === 0 && (
          <>
            <label className="block text-sm font-semibold">Registered company name *<input value={f.legalName} onChange={set("legalName")} className={inp} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Pharmacy licence or commercial register no.<input value={f.licence} onChange={set("licence")} className={inp} /></label>
              <label className="text-sm font-semibold">VAT number (if registered)<input value={f.vat} onChange={set("vat")} className={inp} /></label>
            </div>
            <label className="block text-sm font-semibold">Contact person<input value={f.contact} onChange={set("contact")} className={inp} /></label>
            <label className="block text-sm font-semibold">Registered address<input value={f.address} onChange={set("address")} className={inp} /></label>
            <button disabled={busy || !f.legalName.trim()} onClick={() => save({ action: "profile", profile: { legalName: f.legalName, licence: f.licence, vat: f.vat, contact: f.contact, address: f.address } }, 1)} className="rounded-lg bg-[#ffd814] px-5 py-2 text-sm font-semibold disabled:opacity-50">Save and continue</button>
          </>
        )}
        {step === 1 && (
          <>
            <label className="block text-sm font-semibold">Pick-up address (where our driver collects) *<input value={f.pickup} onChange={set("pickup")} className={inp} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Area shown to customers<input value={f.area} onChange={set("area")} className={inp} /></label>
              <label className="text-sm font-semibold">Time to pack an order (hours)<input value={f.prepHours} onChange={set("prepHours")} inputMode="numeric" className={inp} /></label>
            </div>
            <label className="block text-sm font-semibold">About your store<textarea value={f.about} onChange={set("about")} rows={2} className={inp} /></label>
            <div className="text-sm font-semibold">What do you sell?
              <div className="mt-2 flex flex-wrap gap-2">{CATS.map((c) => <button type="button" key={c} onClick={() => setCats(cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c])} className={`rounded-full border px-3 py-1 text-xs font-normal ${cats.includes(c) ? "border-[#007185] bg-[#e6f4f1] font-semibold" : "border-line"}`}>{c}</button>)}</div>
            </div>
            <label className="block text-sm font-semibold">How many products roughly?<input value={f.catalogueSize} onChange={set("catalogueSize")} className={inp} placeholder="e.g. 300" /></label>
            <button disabled={busy || !f.pickup.trim()} onClick={() => save({ action: "profile", pickup: f.pickup, area: f.area || undefined, about: f.about, prepHours: Math.max(1, Math.min(96, Math.round(Number(f.prepHours) || 24))), profile: { categories: cats, catalogueSize: f.catalogueSize } }, 2)} className="rounded-lg bg-[#ffd814] px-5 py-2 text-sm font-semibold disabled:opacity-50">Save and continue</button>
          </>
        )}
        {step === 2 && (
          <>
            <p className="text-sm text-muted">Where we send your weekly payouts.</p>
            <div className="flex gap-2 text-sm">
              {(["bank", "whish"] as const).map((k) => <button key={k} type="button" onClick={() => setF({ ...f, method: k })} className={`rounded-full border px-4 py-1.5 ${f.method === k ? "border-[#007185] bg-[#e6f4f1] font-semibold" : "border-line"}`}>{k === "bank" ? "Bank transfer" : "Whish"}</button>)}
            </div>
            {f.method === "bank" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">Bank<input value={f.bank} onChange={set("bank")} className={inp} /></label>
                <label className="text-sm font-semibold">Account holder<input value={f.holder} onChange={set("holder")} className={inp} /></label>
                <label className="text-sm font-semibold sm:col-span-2">IBAN or account number<input value={f.account} onChange={set("account")} className={inp} autoComplete="off" /></label>
              </div>
            ) : <label className="block text-sm font-semibold">Whish number<input value={f.whish} onChange={set("whish")} className={inp} /></label>}
            <button disabled={busy || (f.method === "bank" ? !f.bank.trim() || !f.account.trim() : !f.whish.trim())} onClick={() => save({ action: "profile", profile: { payout: f.method === "bank" ? { method: "bank", bank: f.bank, holder: f.holder, account: f.account } : { method: "whish", whish: f.whish } } }, 3)} className="rounded-lg bg-[#ffd814] px-5 py-2 text-sm font-semibold disabled:opacity-50">Save and continue</button>
          </>
        )}
        {step === 3 && (
          <>
            <p className="text-sm text-muted">Your pharmacy licence or commercial register, and the owner&apos;s ID if you like. PDF or photo, under 1.5 MB each. Only the SuperYou team sees them.</p>
            {(p.docs ?? []).length > 0 && <ul className="text-sm">{p.docs!.map((x, i) => <li key={i}>📎 {x.name}</li>)}</ul>}
            <input type="file" accept="application/pdf,image/*" onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 1.5 * 1024 * 1024) return setErr("Each document must be under 1.5 MB.");
              setBusy(true); setErr("");
              try { await call({ action: "doc", name: file.name, type: file.type, data: await read(file) }); location.href = "/seller/?tab=setup"; } catch (er) { setErr((er as Error).message); setBusy(false); }
            }} className="block text-sm" />
            <button disabled={busy || !(p.docs?.length)} onClick={() => setStep(4)} className="rounded-lg bg-[#ffd814] px-5 py-2 text-sm font-semibold disabled:opacity-50">Continue</button>
          </>
        )}
        {step === 4 && (
          <>
            <p className="text-sm">Check your details, then send them for review. You can keep adding products while we check.</p>
            <ul className="space-y-1 text-sm text-muted">
              <li>✓ Company: {p.legalName || f.legalName}</li>
              <li>✓ Pick-up: {seller.pickup || f.pickup}</li>
              <li>✓ Payout: {p.payout?.method === "whish" ? "Whish" : p.payout?.bank || f.bank}</li>
              <li>✓ Documents: {(p.docs ?? []).length}</li>
            </ul>
            <button disabled={busy} onClick={async () => { setBusy(true); setErr(""); try { await call({ action: "submit" }); setDone(true); location.href = "/seller/?tab=setup"; } catch (e) { setErr((e as Error).message); setBusy(false); } }} className="rounded-lg bg-[#ffd814] px-5 py-2 text-sm font-semibold disabled:opacity-50">Send for review</button>
          </>
        )}
      </div>
    </section>
  );
}
