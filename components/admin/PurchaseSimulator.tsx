"use client";

// Admin → Pricing → Purchase simulator: one basket or many random orders, priced under several
// pricing scenarios side by side. Nothing changes in the live shop.

import { useEffect, useMemo, useState } from "react";

type Sc = { id: string; name: string; active: boolean; wa: boolean; waMargin: number | null; delivery: { fee: number; freeThreshold: number }; prime: { enabled: boolean; monthly: number; yearly: number; freeMin: number }; floorPct: number };
type Init = { scenarios: Sc[]; brands: string[]; categories: string[]; products: number; costKnown: number; courierCost: number; zones: string[] };
type Hit = { id: string; name: string; brand: string; price: number; cost: number | null; inStock: boolean };
type Customer = { prime: "none" | "member" | "join" | "year"; waFirst: boolean; welcome: boolean; club: boolean; appFirst: boolean; subscribe: "none" | "first" | "unlocked"; code: string; zone?: string };
type SimLine = { productId: string; name: string; brand: string; qty: number; regular: number; shelf: number; paid: number; cost: number; costKnown: boolean; why: string; marginPct: number };
type Single = { scenario: string; lines: SimLine[]; regularTotal: number; subtotal: number; discounts: { name: string; amount: number }[]; discountTotal: number; delivery: number; primeFee: number; paid: number; goodsCost: number; courier: number; profit: number; marginPct: number; freeDelivery: boolean };
type Batch = { scenario: string; orders: number; refused: number; regular: number; discounts: number; delivery: number; primeFees: number; paid: number; goodsCost: number; courier: number; profit: number; freeDelivery: number; lossOrders: number; avgBasket: number; avgProfit: number; marginPct: number; discountPct: number; freeDeliveryPct: number; byDiscount: { name: string; amount: number }[] };

const m = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const m0 = (n: number) => `${n < 0 ? "−" : ""}$${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
const card = "rounded-xl bg-white p-5 shadow-sm";
const btn = "rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40";
const btn2 = "rounded-lg border border-line bg-white px-3 py-1.5 text-sm hover:border-brand-500";
const inp = "rounded-lg border border-line px-2 py-1.5 text-sm";

async function call<T>(body: unknown): Promise<T> {
  const r = await fetch("/api/admin/purchase-sim/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Something went wrong");
  return d as T;
}

const PROFILES: { name: string; c: Partial<Customer> }[] = [
  { name: "New visitor", c: {} },
  { name: "WhatsApp price first order", c: { waFirst: true } },
  { name: "Welcome code", c: { welcome: true } },
  { name: "SuperPrime member", c: { prime: "member", club: true } },
  { name: "Joining SuperPrime", c: { prime: "join" } },
  { name: "Subscriber (first order)", c: { subscribe: "first" } },
  { name: "Subscriber (unlocked)", c: { subscribe: "unlocked", club: true } },
  { name: "First app order", c: { appFirst: true } },
];
const blank: Customer = { prime: "none", waFirst: false, welcome: false, club: false, appFirst: false, subscribe: "none", code: "" };

export function PurchaseSimulator() {
  const [init, setInit] = useState<Init | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [mode, setMode] = useState<"one" | "many">("one");
  useEffect(() => { call<Init>({ action: "init" }).then((d) => { setInit(d); setSel(d.scenarios.slice(0, 4).map((s) => s.id)); }).catch((e) => setErr(e.message)); }, []);
  if (!init) return <p className="text-sm text-muted">{err || "Loading the scenarios…"}</p>;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Purchase simulator</h1>
        <p className="text-sm text-muted">Price a basket, or many random orders, under each pricing scenario side by side. Nothing changes in the shop. {init.costKnown}% of the {init.products.toLocaleString("en-US")} products have a supplier cost; for the rest the margin you set below is assumed.</p>
      </div>
      <section className={card}>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Scenarios to compare</p>
        <div className="flex flex-wrap gap-2">
          {init.scenarios.map((s) => (
            <button key={s.id} onClick={() => setSel((x) => (x.includes(s.id) ? x.filter((y) => y !== s.id) : [...x, s.id].slice(0, 8)))} className={`rounded-full px-3 py-1.5 text-sm ${sel.includes(s.id) ? "bg-ink text-white" : "border border-line bg-white"}`}>
              {s.name}{s.active ? " · live" : ""}{s.wa ? ` · WhatsApp ${s.waMargin}%` : ""}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{init.scenarios.filter((s) => sel.includes(s.id)).map((s) => `${s.name}: delivery $${s.delivery.fee} (free from $${s.delivery.freeThreshold}), min margin ${s.floorPct}%, SuperPrime ${s.prime.enabled ? `$${s.prime.monthly}/mo · $${s.prime.yearly}/yr` : "off"}`).join(" — ")}</p>
      </section>
      <div className="flex gap-2">
        <button onClick={() => setMode("one")} className={`rounded-full px-3 py-1.5 text-sm ${mode === "one" ? "bg-brand-600 text-white" : "border border-line bg-white"}`}>One basket</button>
        <button onClick={() => setMode("many")} className={`rounded-full px-3 py-1.5 text-sm ${mode === "many" ? "bg-brand-600 text-white" : "border border-line bg-white"}`}>Many simulated orders</button>
      </div>
      {mode === "one" ? <OneBasket init={init} sel={sel} /> : <Many init={init} sel={sel} />}
      <p className="text-xs text-muted">How it prices: the scenario's automatic sales (stopped at its minimum margins), SuperPrice from the last nightly price check, then the WhatsApp price (which replaces every other offer) or the cart rules, a typed code, the best one of welcome code, first app order, Club price and Subscribe &amp; save, and bulk buy. Then delivery and SuperPrime. Courier cost is paid on every order, refused ones included.</p>
    </div>
  );
}

// ── One basket ──
function OneBasket({ init, sel }: { init: Init; sel: string[] }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [items, setItems] = useState<(Hit & { qty: number })[]>([]);
  const [c, setC] = useState<Customer>(blank);
  const [courier, setCourier] = useState(init.courierCost);
  const [assume, setAssume] = useState(30);
  const [res, setRes] = useState<Single[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => call<{ hits: Hit[] }>({ action: "search", q }).then((d) => setHits(d.hits)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  const run = async () => {
    setBusy(true); setErr("");
    try { setRes((await call<{ results: Single[] }>({ action: "single", scenarios: sel, items: items.map((i) => ({ productId: i.id, qty: i.qty })), customer: c, courierCost: courier, assumeMarginPct: assume })).results); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const best = res ? Math.max(...res.map((r) => r.profit)) : 0;
  return (
    <div className="grid gap-4 xl:grid-cols-[400px_1fr]">
      <div className="space-y-4">
        <section className={card}>
          <h2 className="mb-2 font-semibold">Basket</h2>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a product to add…" className={`${inp} w-full`} />
          {hits.length > 0 && (
            <ul className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-line text-sm">
              {hits.map((h) => <li key={h.id}><button className="w-full px-2 py-1.5 text-start hover:bg-brand-50" onClick={() => { setItems((x) => (x.some((y) => y.id === h.id) ? x.map((y) => (y.id === h.id ? { ...y, qty: y.qty + 1 } : y)) : [...x, { ...h, qty: 1 }])); setQ(""); setHits([]); }}><b>{h.brand}</b> {h.name} · {m(h.price)}{h.cost ? <span className="text-muted"> · cost {m(h.cost)}</span> : <span className="text-muted"> · no cost on file</span>}</button></li>)}
            </ul>
          )}
          <ul className="mt-3 divide-y divide-line text-sm">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-2 py-1.5">
                <span className="flex-1"><b>{i.brand}</b> {i.name}<span className="block text-xs text-muted">{m(i.price)}</span></span>
                <input type="number" min={1} max={50} value={i.qty} onChange={(e) => setItems((x) => x.map((y) => (y.id === i.id ? { ...y, qty: Math.max(1, Number(e.target.value) || 1) } : y)))} className={`${inp} w-16 text-right`} />
                <button onClick={() => setItems((x) => x.filter((y) => y.id !== i.id))} className="text-muted" aria-label="Remove">×</button>
              </li>
            ))}
            {!items.length && <li className="py-2 text-muted">Add one or more products.</li>}
          </ul>
        </section>
        <section className={card}>
          <h2 className="mb-2 font-semibold">Customer</h2>
          <div className="mb-3 flex flex-wrap gap-1.5">{PROFILES.map((p) => <button key={p.name} onClick={() => setC({ ...blank, ...p.c })} className="rounded-full border border-line px-2.5 py-1 text-xs hover:border-brand-500">{p.name}</button>)}</div>
          <Field label="SuperPrime"><select value={c.prime} onChange={(e) => setC({ ...c, prime: e.target.value as Customer["prime"] })} className={inp}><option value="none">Not a member</option><option value="member">Member</option><option value="join">Joins (monthly) with this order</option><option value="year">Joins (yearly) with this order</option></select></Field>
          <Field label="Subscribe & save"><select value={c.subscribe} onChange={(e) => setC({ ...c, subscribe: e.target.value as Customer["subscribe"] })} className={inp}><option value="none">One-time order</option><option value="first">Subscription, first order</option><option value="unlocked">Subscription, discount unlocked</option></select></Field>
          <Toggle label="WhatsApp price code (first order)" on={c.waFirst} set={(v) => setC({ ...c, waFirst: v })} />
          <Toggle label="Welcome code from the popup" on={c.welcome} set={(v) => setC({ ...c, welcome: v })} />
          <Toggle label="Club member price" on={c.club} set={(v) => setC({ ...c, club: v })} />
          <Toggle label="First order in the app" on={c.appFirst} set={(v) => setC({ ...c, appFirst: v })} />
          <Field label="Discount code typed"><input value={c.code} onChange={(e) => setC({ ...c, code: e.target.value })} placeholder="e.g. BF20" className={`${inp} w-32`} /></Field>
          <Field label="Delivery area"><select value={c.zone ?? ""} onChange={(e) => setC({ ...c, zone: e.target.value || undefined })} className={inp}><option value="">Default</option>{init.zones.map((z) => <option key={z}>{z}</option>)}</select></Field>
        </section>
        <section className={card}>
          <h2 className="mb-2 font-semibold">Costs</h2>
          <Field label="Courier cost per order ($)"><input type="number" step={0.25} value={courier} onChange={(e) => setCourier(Number(e.target.value) || 0)} className={`${inp} w-24 text-right`} /></Field>
          <Field label="Margin assumed when no cost is on file (%)"><input type="number" value={assume} onChange={(e) => setAssume(Number(e.target.value) || 0)} className={`${inp} w-24 text-right`} /></Field>
          <button className={`${btn} mt-2 w-full`} disabled={!items.length || !sel.length || busy} onClick={run}>{busy ? "Simulating…" : "Simulate this purchase"}</button>
          {err && <p className="mt-2 text-sm text-sale">{err}</p>}
        </section>
      </div>
      <div className="space-y-4">
        {res && (
          <section className={card}>
            <h2 className="mb-3 font-semibold">Result by scenario</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-right text-xs text-muted"><th className="py-1 text-left" />{res.map((r) => <th key={r.scenario} className="px-2">{r.scenario}</th>)}</tr></thead>
                <tbody className="divide-y divide-line text-right">
                  {([["At regular prices", (r: Single) => m(r.regularTotal)], ["After shelf prices", (r: Single) => m(r.subtotal)], ["Discounts", (r: Single) => (r.discountTotal ? `−${m(r.discountTotal)}` : "—")], ["Delivery", (r: Single) => (r.delivery ? m(r.delivery) : "Free")], ["SuperPrime fee", (r: Single) => (r.primeFee ? m(r.primeFee) : "—")]] as const).map(([l, f]) => <tr key={l}><td className="py-1.5 text-left">{l}</td>{res.map((r) => <td key={r.scenario} className="px-2">{f(r)}</td>)}</tr>)}
                  <tr className="font-semibold"><td className="py-1.5 text-left">Customer pays</td>{res.map((r) => <td key={r.scenario} className="px-2">{m(r.paid)}</td>)}</tr>
                  <tr><td className="py-1.5 text-left">Goods cost (supplier)</td>{res.map((r) => <td key={r.scenario} className="px-2">−{m(r.goodsCost)}</td>)}</tr>
                  <tr><td className="py-1.5 text-left">Courier</td>{res.map((r) => <td key={r.scenario} className="px-2">−{m(r.courier)}</td>)}</tr>
                  <tr className="text-base font-bold"><td className="py-2 text-left">We earn</td>{res.map((r) => <td key={r.scenario} className={`px-2 ${r.profit < 0 ? "text-sale" : r.profit === best && res.length > 1 ? "text-brand-600" : ""}`}>{m(r.profit)}<span className="block text-xs font-normal text-muted">{r.marginPct}% of what's paid</span></td>)}</tr>
                </tbody>
              </table>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {res.map((r) => (
                <div key={r.scenario} className="rounded-lg border border-line p-3 text-sm">
                  <button className="flex w-full justify-between font-semibold" onClick={() => setOpen(open === r.scenario ? null : r.scenario)}><span>{r.scenario}</span><span className="text-xs text-muted">{open === r.scenario ? "hide lines" : "show lines"}</span></button>
                  {r.discounts.length > 0 ? <ul className="mt-1 text-xs">{r.discounts.map((d) => <li key={d.name}>{d.name}: −{m(d.amount)}</li>)}</ul> : <p className="mt-1 text-xs text-muted">No discounts</p>}
                  {open === r.scenario && (
                    <table className="mt-2 w-full text-xs">
                      <thead className="text-muted"><tr><th className="text-left">Item</th><th className="text-right">Regular</th><th className="text-right">Paid</th><th className="text-right">Cost</th><th className="text-right">Margin</th></tr></thead>
                      <tbody>{r.lines.map((l) => <tr key={l.productId}><td>{l.qty}× {l.brand} {l.name}<span className="block text-muted">{l.why}</span></td><td className="text-right">{m(l.regular)}</td><td className="text-right">{m(l.paid)}</td><td className="text-right">{m(l.cost)}{!l.costKnown && "*"}</td><td className={`text-right ${l.marginPct < 0 ? "text-sale" : ""}`}>{l.marginPct}%</td></tr>)}</tbody>
                    </table>
                  )}
                </div>
              ))}
            </div>
            {res.some((r) => r.lines.some((l) => !l.costKnown)) && <p className="mt-2 text-xs text-muted">* No supplier cost on file: estimated from the assumed margin.</p>}
          </section>
        )}
        {!res && <p className={`${card} text-sm text-muted`}>Build a basket, choose the customer, then press “Simulate this purchase”.</p>}
      </div>
    </div>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="flex items-center justify-between gap-2 py-1 text-sm"><span>{label}</span>{children}</label>;
const Toggle = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => <label className="flex items-center justify-between gap-2 py-1 text-sm"><span>{label}</span><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /></label>;

// ── Many orders ──
type Params = { orders: number; seed: number; itemsMin: number; itemsMax: number; qtyMax: number; priceMin: number; priceMax: number; brand: string; category: string; shares: Record<string, number>; code: string; courierCost: number; refusedPct: number; assumeMarginPct: number };
const SHARES: [string, string][] = [["primeMember", "SuperPrime members"], ["primeJoin", "Join SuperPrime at checkout"], ["waFirst", "Use a WhatsApp price code"], ["welcome", "Use a welcome code"], ["club", "Club members"], ["appFirst", "First app order"], ["subFirst", "Subscription first orders"], ["subUnlocked", "Subscriptions, discount unlocked"], ["code", "Type the discount code below"]];

function Many({ init, sel }: { init: Init; sel: string[] }) {
  const [p, setP] = useState<Params>({ orders: 300, seed: 7, itemsMin: 1, itemsMax: 3, qtyMax: 2, priceMin: 0, priceMax: 0, brand: "", category: "", shares: { primeMember: 10, primeJoin: 5, waFirst: 20, welcome: 15, club: 20, appFirst: 5, subFirst: 3, subUnlocked: 5, code: 0 }, code: "", courierCost: init.courierCost, refusedPct: 5, assumeMarginPct: 30 });
  const [res, setRes] = useState<Batch[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setErr("");
    try { setRes((await call<{ results: Batch[] }>({ action: "batch", scenarios: sel, params: p })).results); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const num = (k: keyof Params, label: string, step = 1) => <Field label={label}><input type="number" step={step} value={p[k] as number} onChange={(e) => setP({ ...p, [k]: Number(e.target.value) || 0 })} className={`${inp} w-24 text-right`} /></Field>;
  const best = useMemo(() => (res ? Math.max(...res.map((r) => r.profit)) : 0), [res]);
  const maxAbs = res ? Math.max(1, ...res.map((r) => Math.abs(r.profit))) : 1;
  return (
    <div className="grid gap-4 xl:grid-cols-[400px_1fr]">
      <div className="space-y-4">
        <section className={card}>
          <h2 className="mb-2 font-semibold">Orders</h2>
          {num("orders", "How many orders")}{num("itemsMin", "Products per order, from")}{num("itemsMax", "… to")}{num("qtyMax", "Up to this many of each")}
          {num("priceMin", "Product price from ($)")}{num("priceMax", "… to ($, 0 = any)")}
          <Field label="Only this brand"><select value={p.brand} onChange={(e) => setP({ ...p, brand: e.target.value })} className={`${inp} w-40`}><option value="">Any</option>{init.brands.map((b) => <option key={b}>{b}</option>)}</select></Field>
          <Field label="Only this category"><select value={p.category} onChange={(e) => setP({ ...p, category: e.target.value })} className={`${inp} w-40`}><option value="">Any</option>{init.categories.map((b) => <option key={b}>{b}</option>)}</select></Field>
          {num("seed", "Random set no. (same no. = same orders)")}
        </section>
        <section className={card}>
          <h2 className="mb-2 font-semibold">Customers (% of orders)</h2>
          {SHARES.map(([k, l]) => <Field key={k} label={l}><input type="number" min={0} max={100} value={p.shares[k]} onChange={(e) => setP({ ...p, shares: { ...p.shares, [k]: Math.min(100, Math.max(0, Number(e.target.value) || 0)) } })} className={`${inp} w-20 text-right`} /></Field>)}
          <Field label="Discount code"><input value={p.code} onChange={(e) => setP({ ...p, code: e.target.value })} className={`${inp} w-32`} /></Field>
        </section>
        <section className={card}>
          <h2 className="mb-2 font-semibold">Costs</h2>
          {num("courierCost", "Courier cost per order ($)", 0.25)}{num("refusedPct", "Refused at the door (%)")}{num("assumeMarginPct", "Margin assumed with no cost on file (%)")}
          <button className={`${btn} mt-2 w-full`} disabled={!sel.length || busy} onClick={run}>{busy ? "Simulating…" : `Simulate ${p.orders} orders`}</button>
          {err && <p className="mt-2 text-sm text-sale">{err}</p>}
        </section>
      </div>
      <div className="space-y-4">
        {res ? (
          <>
            <section className={card}>
              <h2 className="mb-3 font-semibold">Profit over {res[0]?.orders} simulated orders</h2>
              <div className="space-y-2">
                {res.map((r) => (
                  <div key={r.scenario} className="grid grid-cols-[160px_1fr_100px] items-center gap-3 text-sm">
                    <span className="truncate">{r.scenario}</span>
                    <div className="h-4 rounded bg-[#f1f1f1]"><div className={`h-4 rounded ${r.profit < 0 ? "bg-sale" : r.profit === best ? "bg-brand-600" : "bg-[#9aa5a0]"}`} style={{ width: `${(Math.abs(r.profit) / maxAbs) * 100}%` }} /></div>
                    <b className={`text-right ${r.profit < 0 ? "text-sale" : ""}`}>{m0(r.profit)}</b>
                  </div>
                ))}
              </div>
            </section>
            <section className={card}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-right text-xs text-muted"><th className="py-1 text-left" />{res.map((r) => <th key={r.scenario} className="px-2">{r.scenario}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line text-right">
                    {([
                      ["Customers paid", (r: Batch) => m0(r.paid)], ["Average basket", (r: Batch) => m(r.avgBasket)], ["Discounts given", (r: Batch) => `${m0(r.discounts)} (${r.discountPct}%)`],
                      ["Delivery fees charged", (r: Batch) => m0(r.delivery)], ["SuperPrime fees", (r: Batch) => m0(r.primeFees)], ["Free delivery", (r: Batch) => `${r.freeDeliveryPct}% of orders`],
                      ["Goods cost", (r: Batch) => `−${m0(r.goodsCost)}`], ["Courier (refused included)", (r: Batch) => `−${m0(r.courier)}`],
                    ] as const).map(([l, f]) => <tr key={l}><td className="py-1.5 text-left">{l}</td>{res.map((r) => <td key={r.scenario} className="px-2">{f(r)}</td>)}</tr>)}
                    <tr className="text-base font-bold"><td className="py-2 text-left">Profit</td>{res.map((r) => <td key={r.scenario} className={`px-2 ${r.profit < 0 ? "text-sale" : r.profit === best ? "text-brand-600" : ""}`}>{m0(r.profit)}<span className="block text-xs font-normal text-muted">{r.marginPct}% · {m(r.avgProfit)}/order</span></td>)}</tr>
                    <tr><td className="py-1.5 text-left">Orders that lose money</td>{res.map((r) => <td key={r.scenario} className={`px-2 ${r.lossOrders ? "text-sale" : ""}`}>{r.lossOrders}</td>)}</tr>
                  </tbody>
                </table>
              </div>
            </section>
            <section className={card}>
              <h2 className="mb-2 font-semibold">Where the discounts went</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {res.map((r) => <div key={r.scenario} className="text-sm"><p className="font-semibold">{r.scenario}</p><ul className="text-xs">{r.byDiscount.length ? r.byDiscount.map((d) => <li key={d.name} className="flex justify-between"><span>{d.name}</span><span>{m0(d.amount)}</span></li>) : <li className="text-muted">None</li>}</ul></div>)}
              </div>
            </section>
          </>
        ) : <p className={`${card} text-sm text-muted`}>Set the mix of orders and customers, then press “Simulate”. Every scenario gets exactly the same random orders, so the difference is only the pricing.</p>}
      </div>
    </div>
  );
}
