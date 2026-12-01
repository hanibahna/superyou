"use client";

// Admin → Accounting: books on the Lebanese chart of accounts (fed by orders), reports, VAT,
// manual entries, and a what-if simulator that starts from the real numbers in the books.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Account = { code: string; name: string; type: string; custom?: boolean; hidden?: boolean };
type Line = { a: string; d: number; c: number; party?: string };
type Entry = { id: string; date: string; ref: string; memo: string; lines: Line[]; auto: boolean; source?: string; by: string };
type Bal = { code: string; name: string; type: string; d: number; c: number; balance: number; amount?: number };

const TABS = [
  ["overview", "Overview"], ["journal", "Journal"], ["ledger", "Account ledger"], ["trial", "Trial balance"], ["pl", "Profit & loss"],
  ["bs", "Balance sheet"], ["vat", "VAT"], ["whatif", "What-if"], ["chart", "Chart of accounts"], ["settings", "Settings"],
] as const;
type Tab = (typeof TABS)[number][0];

const m = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const m0 = (n: number) => `${n < 0 ? "−" : ""}$${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
const lbp = (n: number) => `${Math.round(n).toLocaleString("en-US")} LBP`;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Beirut" });
const card = "rounded-xl bg-white p-5 shadow-sm";
const btn = "rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40";
const btn2 = "rounded-lg border border-line bg-white px-3 py-1.5 text-sm hover:border-brand-500";
const inp = "rounded-lg border border-line px-2 py-1.5 text-sm";

function periods() {
  const t = today(), y = t.slice(0, 4), mo = Number(t.slice(5, 7));
  const q0 = Math.floor((mo - 1) / 3) * 3 + 1;
  const last = new Date(`${t.slice(0, 7)}-01T12:00:00Z`); last.setUTCDate(0);
  const lm = last.toISOString().slice(0, 10);
  return [
    ["This month", `${t.slice(0, 7)}-01`, t], ["Last month", `${lm.slice(0, 7)}-01`, lm],
    ["This quarter", `${y}-${String(q0).padStart(2, "0")}-01`, t], ["This year", `${y}-01-01`, t], ["All time", "2000-01-01", t],
  ] as const;
}

async function api<T>(view: string, from: string, to: string, extra = ""): Promise<T> {
  const r = await fetch(`/api/admin/accounting/?view=${view}&from=${from}&to=${to}${extra}`, { cache: "no-store" });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn't load");
  return r.json();
}
async function post(body: unknown) {
  const r = await fetch("/api/admin/accounting/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Something went wrong");
  return d;
}

function csv(name: string, rows: (string | number)[][]) {
  const text = rows.map((r) => r.map((c) => (typeof c === "string" && /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  a.download = name;
  a.click();
}

export function AccountingView() {
  const [tab, setTab] = useState<Tab>("overview");
  const ps = periods();
  const [from, setFrom] = useState<string>(ps[3][1]);
  const [to, setTo] = useState<string>(ps[3][2]);
  const [chart, setChart] = useState<Account[]>([]);
  const [msg, setMsg] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => { api<{ chart: Account[] }>("chart", from, to).then((d) => setChart(d.chart)).catch(() => {}); }, [tick, from, to]);
  const name = useCallback((code: string) => chart.find((a) => a.code === code)?.name ?? code, [chart]);

  const sync = async () => {
    setSyncing(true); setMsg("");
    try { const r = await post({ action: "sync" }); setMsg(`Posted ${r.orders} orders: ${r.changed} entries updated${r.locked ? `, ${r.locked} left alone (locked period)` : ""}${r.failed ? `, ${r.failed} couldn't be posted (see logs)` : ""}.`); setTick((x) => x + 1); }
    catch (e) { setMsg((e as Error).message); }
    setSyncing(false);
  };

  const dated = !["chart", "settings", "whatif"].includes(tab);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Accounting</h1>
          <p className="text-sm text-muted">Books on the Lebanese chart of accounts, in USD with LBP for VAT. Orders post themselves: sale on delivery, goods owed to the supplier, courier fee, courier cash, supplier payments and refunds.</p>
        </div>
        <button onClick={sync} disabled={syncing} className={btn}>{syncing ? "Posting…" : "Post all orders now"}</button>
      </div>
      {msg && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm">{msg}</p>}
      <div className="flex flex-wrap gap-1.5">
        {TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`rounded-full px-3 py-1.5 text-sm ${tab === k ? "bg-ink text-white" : "border border-line bg-white"}`}>{l}</button>)}
      </div>
      {dated && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {ps.map(([l, a, b]) => <button key={l} onClick={() => { setFrom(a); setTo(b); }} className={`rounded-lg px-2.5 py-1 ${from === a && to === b ? "bg-brand-600 text-white" : "border border-line bg-white"}`}>{l}</button>)}
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inp} /> to <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inp} />
        </div>
      )}
      {tab === "overview" && <Overview from={from} to={to} tick={tick} />}
      {tab === "journal" && <Journal from={from} to={to} tick={tick} chart={chart} name={name} onChange={() => setTick((x) => x + 1)} />}
      {tab === "ledger" && <Ledger from={from} to={to} tick={tick} chart={chart} />}
      {tab === "trial" && <Trial from={from} to={to} tick={tick} />}
      {tab === "pl" && <PL from={from} to={to} tick={tick} />}
      {tab === "bs" && <BS to={to} tick={tick} />}
      {tab === "vat" && <Vat from={from} to={to} tick={tick} />}
      {tab === "whatif" && <WhatIf />}
      {tab === "chart" && <Chart chart={chart} onChange={() => setTick((x) => x + 1)} />}
      {tab === "settings" && <Settings chart={chart} onChange={() => setTick((x) => x + 1)} />}
      <p className="text-xs text-muted">Account numbers follow the Lebanese unified plan (Law 27/1980, Decree 4665/1983). Have your accountant confirm the sub-accounts and VAT status before filing; you can rename or add accounts in Chart of accounts.</p>
    </div>
  );
}

function useData<T>(view: string, from: string, to: string, tick: number, extra = "") {
  const [d, setD] = useState<T | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { setD(null); setErr(""); api<T>(view, from, to, extra).then(setD).catch((e) => setErr(e.message)); }, [view, from, to, tick, extra]);
  return { d, err };
}
const Loading = ({ err }: { err: string }) => <p className="text-sm text-muted">{err || "Loading…"}</p>;

// ── Overview ──
type Ov = { pl: { sales: number; cogs: number; gross: number; totalIncome: number; totalExpense: number; result: number }; months: { month: string; income: number; expense: number; result: number }[]; cash: number; courierHolds: number; supplierOwed: number; customersOwe: number; giftCards: number; vat: { due: number; dueLbp: number }; vatOn: boolean; entries: number; lastSync: string | null };
function Overview({ from, to, tick }: { from: string; to: string; tick: number }) {
  const { d, err } = useData<Ov>("overview", from, to, tick);
  if (!d) return <Loading err={err} />;
  const tiles = [
    ["Net sales", m(d.pl.sales)], ["Gross profit", m(d.pl.gross)], ["Gross margin", d.pl.sales ? `${((d.pl.gross / d.pl.sales) * 100).toFixed(1)}%` : "—"], ["Net result", m(d.pl.result)],
    ["Cash & bank", m(d.cash)], ["Courier holds", m(d.courierHolds)], ["Owed to supplier", m(d.supplierOwed)], ["Gift cards outstanding", m(d.giftCards)],
  ];
  const max = Math.max(1, ...d.months.flatMap((x) => [x.income, x.expense]));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([l, v]) => <div key={l} className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-muted">{l}</p><p className="mt-1 text-xl font-semibold">{v}</p></div>)}
      </div>
      {d.vatOn && <p className={card + " text-sm"}>VAT due for this period: <b>{m(d.vat.due)}</b> ({lbp(d.vat.dueLbp)}). See the VAT tab for the return figures.</p>}
      <section className={card}>
        <h2 className="mb-3 font-semibold">Month by month</h2>
        {d.months.length ? (
          <div className="space-y-2 text-sm">
            {d.months.map((x) => (
              <div key={x.month} className="grid grid-cols-[70px_1fr_90px] items-center gap-3">
                <span className="text-muted">{x.month}</span>
                <div className="space-y-1">
                  <div className="h-2.5 rounded bg-brand-600" style={{ width: `${(x.income / max) * 100}%` }} title={`Income ${m(x.income)}`} />
                  <div className="h-2.5 rounded bg-[#c9c9c9]" style={{ width: `${(x.expense / max) * 100}%` }} title={`Expenses ${m(x.expense)}`} />
                </div>
                <span className={`text-right font-semibold ${x.result < 0 ? "text-sale" : ""}`}>{m(x.result)}</span>
              </div>
            ))}
            <p className="text-xs text-muted">Green: income · grey: expenses · right: result.</p>
          </div>
        ) : <p className="text-sm text-muted">No entries in this period yet. Press “Post all orders now” to post the delivered orders.</p>}
      </section>
      <p className="text-xs text-muted">{d.entries} entries in this period{d.lastSync ? ` · last full posting ${new Date(d.lastSync).toLocaleString("en-GB", { timeZone: "Asia/Beirut" })}` : ""}.</p>
    </div>
  );
}

// ── Journal (+ manual entries) ──
const TEMPLATES: { label: string; memo: string; lines: Line[] }[] = [
  { label: "Expense paid in cash", memo: "Expense", lines: [{ a: "6262", d: 0, c: 0 }, { a: "5301", d: 0, c: 0 }] },
  { label: "Ads paid by card", memo: "Meta ads", lines: [{ a: "6231", d: 0, c: 0 }, { a: "5121", d: 0, c: 0 }] },
  { label: "Rent", memo: "Rent", lines: [{ a: "6132", d: 0, c: 0 }, { a: "5121", d: 0, c: 0 }] },
  { label: "Salaries", memo: "Salaries", lines: [{ a: "641", d: 0, c: 0 }, { a: "645", d: 0, c: 0 }, { a: "421", d: 0, c: 0 }, { a: "431", d: 0, c: 0 }] },
  { label: "Capital paid in", memo: "Capital paid in", lines: [{ a: "5121", d: 0, c: 0 }, { a: "101", d: 0, c: 0 }] },
  { label: "Owner advance", memo: "Owner's current account", lines: [{ a: "5301", d: 0, c: 0 }, { a: "455", d: 0, c: 0 }] },
  { label: "Cash deposited in bank", memo: "Cash to bank", lines: [{ a: "5121", d: 0, c: 0 }, { a: "5301", d: 0, c: 0 }] },
  { label: "Pay the courier its fees", memo: "Courier fees paid", lines: [{ a: "4671", d: 0, c: 0 }, { a: "5301", d: 0, c: 0 }] },
  { label: "VAT paid to the Ministry", memo: "VAT return paid", lines: [{ a: "4427", d: 0, c: 0 }, { a: "4426", d: 0, c: 0 }, { a: "5121", d: 0, c: 0 }] },
  { label: "Blank", memo: "", lines: [{ a: "", d: 0, c: 0 }, { a: "", d: 0, c: 0 }] },
];

function Journal({ from, to, tick, chart, name, onChange }: { from: string; to: string; tick: number; chart: Account[]; name: (c: string) => string; onChange: () => void }) {
  const { d, err } = useData<{ entries: Entry[] }>("journal", from, to, tick);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "auto" | "manual">("all");
  const [form, setForm] = useState<{ id?: string; date: string; ref: string; memo: string; lines: Line[] } | null>(null);
  const [err2, setErr2] = useState("");
  const list = useMemo(() => (d?.entries ?? []).filter((e) => (only === "all" || (only === "auto") === e.auto) && (!q || `${e.ref} ${e.memo} ${e.lines.map((l) => `${l.a} ${l.party ?? ""}`).join(" ")}`.toLowerCase().includes(q.toLowerCase()))), [d, q, only]);
  if (!d) return <Loading err={err} />;
  const totD = form ? form.lines.reduce((s, l) => s + (l.d || 0), 0) : 0, totC = form ? form.lines.reduce((s, l) => s + (l.c || 0), 0) : 0;
  const save = async () => {
    setErr2("");
    try { await post({ action: "entry", ...form, lines: form!.lines.filter((l) => l.a && (l.d || l.c)) }); setForm(null); onChange(); }
    catch (e) { setErr2((e as Error).message); }
  };
  const del = async (id: string) => { if (!confirm("Delete this entry?")) return; try { await post({ action: "delete", id }); onChange(); } catch (e) { alert((e as Error).message); } };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className={inp} onChange={(e) => { const t = TEMPLATES[Number(e.target.value)]; if (t) setForm({ date: today(), ref: "", memo: t.memo, lines: t.lines.map((l) => ({ ...l })) }); e.target.value = ""; }} defaultValue="">
          <option value="" disabled>+ New entry…</option>
          {TEMPLATES.map((t, i) => <option key={t.label} value={i}>{t.label}</option>)}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search order, memo, account…" className={`${inp} w-60`} />
        <select value={only} onChange={(e) => setOnly(e.target.value as typeof only)} className={inp}><option value="all">All entries</option><option value="auto">From orders</option><option value="manual">Manual</option></select>
        <button className={btn2} onClick={() => csv(`journal-${from}-${to}.csv`, [["Date", "Entry", "Ref", "Memo", "Account", "Account name", "Party", "Debit", "Credit"], ...list.flatMap((e) => e.lines.map((l) => [e.date, e.id, e.ref, e.memo, l.a, name(l.a), l.party ?? "", l.d, l.c]))])}>Export CSV</button>
      </div>
      {form && (
        <section className={card}>
          <h2 className="mb-3 font-semibold">{form.id ? "Edit entry" : "New entry"}</h2>
          <div className="grid gap-2 sm:grid-cols-[150px_150px_1fr]">
            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inp} />
            <input value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} placeholder="Reference (invoice no.)" className={inp} />
            <input value={form.memo} onChange={(e) => setForm({ ...form, memo: e.target.value })} placeholder="Description" className={inp} />
          </div>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs text-muted"><tr><th>Account</th><th>Party (optional)</th><th className="w-28">Debit $</th><th className="w-28">Credit $</th><th /></tr></thead>
            <tbody>
              {form.lines.map((l, i) => (
                <tr key={i}>
                  <td className="pr-2 py-1"><select value={l.a} onChange={(e) => setForm({ ...form, lines: form.lines.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} className={`${inp} w-full`}><option value="">Choose…</option>{chart.filter((a) => !a.hidden).map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></td>
                  <td className="pr-2"><input value={l.party ?? ""} onChange={(e) => setForm({ ...form, lines: form.lines.map((x, j) => (j === i ? { ...x, party: e.target.value || undefined } : x)) })} className={`${inp} w-full`} /></td>
                  <td className="pr-2"><input type="number" step="0.01" min="0" value={l.d || ""} onChange={(e) => setForm({ ...form, lines: form.lines.map((x, j) => (j === i ? { ...x, d: Number(e.target.value) || 0, c: 0 } : x)) })} className={`${inp} w-full text-right`} /></td>
                  <td className="pr-2"><input type="number" step="0.01" min="0" value={l.c || ""} onChange={(e) => setForm({ ...form, lines: form.lines.map((x, j) => (j === i ? { ...x, c: Number(e.target.value) || 0, d: 0 } : x)) })} className={`${inp} w-full text-right`} /></td>
                  <td><button onClick={() => setForm({ ...form, lines: form.lines.filter((_, j) => j !== i) })} className="text-muted" aria-label="Remove line">×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <button className={btn2} onClick={() => setForm({ ...form, lines: [...form.lines, { a: "", d: 0, c: 0 }] })}>+ Line</button>
            <span className={Math.abs(totD - totC) < 0.005 && totD > 0 ? "text-brand-600" : "text-sale"}>Debit {m(totD)} · Credit {m(totC)} {Math.abs(totD - totC) < 0.005 && totD > 0 ? "✓ balanced" : `· difference ${m(totD - totC)}`}</span>
          </div>
          {err2 && <p className="mt-2 text-sm text-sale">{err2}</p>}
          <div className="mt-3 flex gap-2"><button className={btn} disabled={Math.abs(totD - totC) >= 0.005 || !totD || !form.memo} onClick={save}>Save entry</button><button className={btn2} onClick={() => setForm(null)}>Cancel</button></div>
        </section>
      )}
      <section className={card}>
        <p className="mb-2 text-sm text-muted">{list.length} entries</p>
        <div className="divide-y divide-line">
          {list.slice(0, 300).map((e) => (
            <div key={e.id} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p><span className="text-muted">{e.date}</span> · <b>{e.memo}</b> {e.source ? <Link href={`/admin/orders/${e.source}/`} className="text-xs underline">{e.source}</Link> : e.ref ? <span className="text-xs text-muted">{e.ref}</span> : null}</p>
                <span className="text-xs text-muted">{e.auto ? "from order" : <>manual · {e.by} · <button className="underline" onClick={() => setForm({ id: e.id, date: e.date, ref: e.ref, memo: e.memo, lines: e.lines })}>edit</button> · <button className="underline" onClick={() => del(e.id)}>delete</button></>}</span>
              </div>
              <table className="mt-1 w-full text-xs">
                <tbody>{e.lines.map((l, i) => <tr key={i}><td className={`py-0.5 ${l.c ? "pl-6" : ""}`}>{l.a} · {name(l.a)}{l.party ? <span className="text-muted"> · {l.party}</span> : null}</td><td className="w-24 text-right">{l.d ? m(l.d) : ""}</td><td className="w-24 text-right">{l.c ? m(l.c) : ""}</td></tr>)}</tbody>
              </table>
            </div>
          ))}
          {!list.length && <p className="py-3 text-sm text-muted">No entries.</p>}
        </div>
      </section>
    </div>
  );
}

// ── Account ledger ──
function Ledger({ from, to, tick, chart }: { from: string; to: string; tick: number; chart: Account[] }) {
  const [code, setCode] = useState("5301");
  const { d, err } = useData<{ opening: number; rows: { id: string; date: string; ref: string; memo: string; party?: string; d: number; c: number; balance: number }[] }>("ledger", from, to, tick, `&account=${code}`);
  return (
    <section className={card}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select value={code} onChange={(e) => setCode(e.target.value)} className={inp}>{chart.filter((a) => !a.hidden).map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select>
        {d && <button className={btn2} onClick={() => csv(`ledger-${code}-${from}-${to}.csv`, [["Date", "Ref", "Memo", "Party", "Debit", "Credit", "Balance"], ...d.rows.map((r) => [r.date, r.ref, r.memo, r.party ?? "", r.d, r.c, r.balance])])}>Export CSV</button>}
      </div>
      {!d ? <Loading err={err} /> : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Date</th><th>Ref</th><th>Description</th><th className="text-right">Debit</th><th className="text-right">Credit</th><th className="text-right">Balance</th></tr></thead>
          <tbody className="divide-y divide-line">
            <tr><td className="py-1.5" colSpan={5}>Opening balance</td><td className="text-right font-semibold">{m(d.opening)}</td></tr>
            {d.rows.map((r, i) => <tr key={i}><td className="py-1.5">{r.date}</td><td className="text-xs">{r.ref}</td><td>{r.memo}{r.party ? <span className="text-muted"> · {r.party}</span> : null}</td><td className="text-right">{r.d ? m(r.d) : ""}</td><td className="text-right">{r.c ? m(r.c) : ""}</td><td className="text-right font-semibold">{m(r.balance)}</td></tr>)}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ── Trial balance ──
function Trial({ from, to, tick }: { from: string; to: string; tick: number }) {
  const { d, err } = useData<{ rows: Bal[] }>("trial", from, to, tick);
  if (!d) return <Loading err={err} />;
  const td = d.rows.reduce((s, r) => s + r.d, 0), tc = d.rows.reduce((s, r) => s + r.c, 0);
  return (
    <section className={card}>
      <div className="mb-2 flex justify-between"><h2 className="font-semibold">Trial balance</h2><button className={btn2} onClick={() => csv(`trial-balance-${from}-${to}.csv`, [["Account", "Name", "Debit", "Credit", "Balance"], ...d.rows.map((r) => [r.code, r.name, r.d, r.c, r.balance])])}>Export CSV</button></div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="py-1">Account</th><th>Name</th><th className="text-right">Debit</th><th className="text-right">Credit</th><th className="text-right">Balance</th></tr></thead>
        <tbody className="divide-y divide-line">{d.rows.map((r) => <tr key={r.code}><td className="py-1.5 font-mono">{r.code}</td><td>{r.name}</td><td className="text-right">{m(r.d)}</td><td className="text-right">{m(r.c)}</td><td className="text-right font-semibold">{r.balance >= 0 ? `${m(r.balance)} Dr` : `${m(-r.balance)} Cr`}</td></tr>)}</tbody>
        <tfoot className="border-t-2 border-ink font-semibold"><tr><td className="py-1.5" colSpan={2}>Total {Math.abs(td - tc) < 0.01 ? "✓ balanced" : "⚠ not balanced"}</td><td className="text-right">{m(td)}</td><td className="text-right">{m(tc)}</td><td /></tr></tfoot>
      </table>
    </section>
  );
}

// ── P&L ──
type PLd = { income: Bal[]; expense: Bal[]; sales: number; cogs: number; gross: number; totalIncome: number; totalExpense: number; result: number };
function Rows({ rows }: { rows: Bal[] }) {
  return <>{rows.map((r) => <tr key={r.code}><td className="py-1 pl-4 font-mono text-xs text-muted">{r.code}</td><td>{r.name}</td><td className="text-right">{m(r.amount ?? 0)}</td></tr>)}</>;
}
function PL({ from, to, tick }: { from: string; to: string; tick: number }) {
  const { d, err } = useData<PLd>("pl", from, to, tick);
  if (!d) return <Loading err={err} />;
  return (
    <section className={card}>
      <h2 className="mb-2 font-semibold">Profit & loss, {from} to {to}</h2>
      <table className="w-full text-sm">
        <tbody>
          <tr><td colSpan={3} className="pt-2 font-semibold">Revenue (class 7)</td></tr><Rows rows={d.income} />
          <tr className="border-t border-line font-semibold"><td colSpan={2} className="py-1">Total revenue</td><td className="text-right">{m(d.totalIncome)}</td></tr>
          <tr><td colSpan={3} className="pt-3 font-semibold">Expenses (class 6)</td></tr><Rows rows={d.expense} />
          <tr className="border-t border-line font-semibold"><td colSpan={2} className="py-1">Total expenses</td><td className="text-right">{m(d.totalExpense)}</td></tr>
          <tr className="border-t-2 border-ink text-base font-bold"><td colSpan={2} className="py-2">Net result</td><td className={`text-right ${d.result < 0 ? "text-sale" : ""}`}>{m(d.result)}</td></tr>
        </tbody>
      </table>
      <p className="mt-2 text-sm text-muted">Gross profit on merchandise: {m(d.gross)} ({d.sales ? ((d.gross / d.sales) * 100).toFixed(1) : 0}% of net sales {m(d.sales)}).</p>
    </section>
  );
}

// ── Balance sheet ──
type BSd = { assets: Bal[]; liabilities: Bal[]; equity: Bal[]; result: number; totalAssets: number; totalLiabilities: number; totalEquity: number; check: number };
function BS({ to, tick }: { to: string; tick: number }) {
  const { d, err } = useData<BSd>("bs", "2000-01-01", to, tick);
  if (!d) return <Loading err={err} />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card}>
        <h2 className="mb-2 font-semibold">Assets at {to}</h2>
        <table className="w-full text-sm"><tbody><Rows rows={d.assets} /><tr className="border-t-2 border-ink font-bold"><td colSpan={2} className="py-1.5">Total assets</td><td className="text-right">{m(d.totalAssets)}</td></tr></tbody></table>
      </section>
      <section className={card}>
        <h2 className="mb-2 font-semibold">Equity & liabilities</h2>
        <table className="w-full text-sm"><tbody>
          <Rows rows={d.equity} /><tr><td className="py-1 pl-4 font-mono text-xs text-muted">120</td><td>Result to date (not yet closed)</td><td className="text-right">{m(d.result)}</td></tr>
          <tr className="border-t border-line font-semibold"><td colSpan={2} className="py-1">Total equity</td><td className="text-right">{m(d.totalEquity)}</td></tr>
          <Rows rows={d.liabilities} /><tr className="border-t border-line font-semibold"><td colSpan={2} className="py-1">Total liabilities</td><td className="text-right">{m(d.totalLiabilities)}</td></tr>
          <tr className="border-t-2 border-ink font-bold"><td colSpan={2} className="py-1.5">Total</td><td className="text-right">{m(d.totalEquity + d.totalLiabilities)}</td></tr>
        </tbody></table>
        <p className={`mt-2 text-xs ${Math.abs(d.check) < 0.01 ? "text-muted" : "text-sale"}`}>{Math.abs(d.check) < 0.01 ? "✓ Assets equal equity plus liabilities." : `Difference ${m(d.check)}: check for an unbalanced entry.`}</p>
      </section>
    </div>
  );
}

// ── VAT ──
function Vat({ from, to, tick }: { from: string; to: string; tick: number }) {
  const { d, err } = useData<{ taxableSales: number; collected: number; recoverable: number; due: number; collectedLbp: number; recoverableLbp: number; dueLbp: number; vatOn: boolean; rate: number; lbpRate: number }>("vat", from, to, tick);
  if (!d) return <Loading err={err} />;
  return (
    <section className={card}>
      <h2 className="mb-1 font-semibold">VAT return figures, {from} to {to}</h2>
      {!d.vatOn && <p className="mb-3 rounded-lg bg-[#fff7e6] px-3 py-2 text-sm">VAT is switched off in Settings, so no VAT is split out of sales. Registration is compulsory above LBP 5 billion of taxable turnover over one to four quarters: switch it on once SuperYou is registered.</p>}
      <table className="w-full max-w-xl text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="py-1" /><th className="text-right">USD</th><th className="text-right">LBP at {d.lbpRate.toLocaleString("en-US")}</th></tr></thead>
        <tbody className="divide-y divide-line">
          <tr><td className="py-1.5">Taxable sales (net)</td><td className="text-right">{m(d.taxableSales)}</td><td className="text-right">{lbp(d.taxableSales * d.lbpRate)}</td></tr>
          <tr><td className="py-1.5">VAT collected ({d.rate}%) · 4427</td><td className="text-right">{m(d.collected)}</td><td className="text-right">{lbp(d.collectedLbp)}</td></tr>
          <tr><td className="py-1.5">VAT recoverable · 4426</td><td className="text-right">{m(d.recoverable)}</td><td className="text-right">{lbp(d.recoverableLbp)}</td></tr>
          <tr className="font-bold"><td className="py-1.5">{d.due >= 0 ? "VAT payable" : "VAT credit"}</td><td className="text-right">{m(Math.abs(d.due))}</td><td className="text-right">{lbp(Math.abs(d.dueLbp))}</td></tr>
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted">Returns are quarterly, due within a month of the quarter's end. Choose “This quarter” or a custom quarter above. When paid, record it with the “VAT paid to the Ministry” entry.</p>
    </section>
  );
}

// ── What-if ──
type V = Record<string, number>;
type Base = V & { fromBooks: number; orders: number; months: number };
const FIELDS: { k: string; label: string; unit: string; step: number; group: string; help?: string }[] = [
  { k: "orders", label: "Orders a month", unit: "", step: 1, group: "Sales" },
  { k: "growth", label: "Monthly growth in orders", unit: "%", step: 1, group: "Sales" },
  { k: "aov", label: "Average basket (incl. VAT)", unit: "$", step: 1, group: "Sales" },
  { k: "margin", label: "Gross margin on products", unit: "%", step: 0.5, group: "Sales", help: "After discounts, against the supplier cost" },
  { k: "refundPct", label: "Refunds and returns", unit: "%", step: 0.5, group: "Sales" },
  { k: "paidDeliveryShare", label: "Orders that pay delivery", unit: "%", step: 1, group: "Delivery", help: "The rest get it free (over the threshold)" },
  { k: "deliveryFee", label: "Delivery fee charged", unit: "$", step: 0.5, group: "Delivery" },
  { k: "courierCost", label: "Courier cost per order", unit: "$", step: 0.25, group: "Delivery" },
  { k: "refusalPct", label: "Refused at the door (courier paid, no sale)", unit: "%", step: 0.5, group: "Delivery" },
  { k: "primeMembers", label: "SuperPrime members", unit: "", step: 5, group: "SuperPrime" },
  { k: "primeGrowth", label: "Monthly growth in members", unit: "%", step: 1, group: "SuperPrime" },
  { k: "primePrice", label: "Average fee per member a month", unit: "$", step: 0.25, group: "SuperPrime" },
  { k: "primeOrderShare", label: "Orders placed by members (free delivery)", unit: "%", step: 1, group: "SuperPrime" },
  { k: "ads", label: "Advertising a month", unit: "$", step: 50, group: "Costs" },
  { k: "fixed", label: "Other costs a month (rent, salaries, software…)", unit: "$", step: 50, group: "Costs" },
  { k: "vatOn", label: "VAT registered (1 = yes)", unit: "", step: 1, group: "Costs" },
];

function fromBase(b: Base): V {
  return { orders: b.ordersPerMonth || 100, growth: 5, aov: b.aov, margin: b.marginPct, refundPct: 2, paidDeliveryShare: b.paidDeliveryShare, deliveryFee: b.deliveryFee, courierCost: b.courierCost,
    refusalPct: 5, primeMembers: b.primeMembers, primeGrowth: 10, primePrice: b.primeMembers ? b.primeIncome / b.primeMembers || b.primePrice : b.primePrice, primeOrderShare: 0, ads: b.adsPerMonth, fixed: b.fixedPerMonth, vatOn: b.vatOn ? 1 : 0, vatRate: b.vatRate };
}

function project(v: V) {
  const vatF = v.vatOn ? 1 + (v.vatRate || 11) / 100 : 1;
  const pay = (v.paidDeliveryShare / 100) * (1 - v.primeOrderShare / 100);
  const perOrder = (v.aov / vatF) * (v.margin / 100) * (1 - v.refundPct / 100) + (pay * v.deliveryFee) / vatF - v.courierCost * (1 + v.refusalPct / 100);
  const months = Array.from({ length: 12 }, (_, t) => {
    const orders = v.orders * Math.pow(1 + v.growth / 100, t);
    const goods = (orders * v.aov) / vatF;
    const gp = goods * (v.margin / 100) * (1 - v.refundPct / 100);
    const delivery = (orders * pay * v.deliveryFee) / vatF;
    const courier = orders * v.courierCost * (1 + v.refusalPct / 100);
    const prime = (v.primeMembers * Math.pow(1 + v.primeGrowth / 100, t) * v.primePrice) / vatF;
    const profit = gp + delivery + prime - courier - v.ads - v.fixed;
    return { t: t + 1, orders, revenue: goods + delivery + prime, gp, delivery, courier, prime, profit };
  });
  let cum = 0;
  const withCum = months.map((x) => ({ ...x, cum: (cum += x.profit) }));
  const prime0 = (v.primeMembers * v.primePrice) / vatF;
  const breakEven = perOrder > 0 ? Math.max(0, (v.ads + v.fixed - prime0) / perOrder) : Infinity;
  return { months: withCum, perOrder, breakEven, year: withCum.reduce((s, x) => s + x.profit, 0), revenue: withCum.reduce((s, x) => s + x.revenue, 0) };
}

const PRESETS: { name: string; about: string; apply: (v: V) => V }[] = [
  { name: "WhatsApp price launch", about: "7% margin on everything, about 50% more orders", apply: (v) => ({ ...v, margin: 7, orders: Math.round(v.orders * 1.5) }) },
  { name: "SuperPrime at $2.99", about: "Cheaper membership: 3× members, a third of orders by members", apply: (v) => ({ ...v, primePrice: 2.33, primeMembers: Math.max(50, v.primeMembers * 3), primeOrderShare: 30, orders: Math.round(v.orders * 1.15) }) },
  { name: "Courier at $3", about: "Negotiate the courier down by $1", apply: (v) => ({ ...v, courierCost: v.courierCost - 1 }) },
  { name: "Double ad spend", about: "Twice the ads, about 40% more orders (assumption)", apply: (v) => ({ ...v, ads: Math.max(500, v.ads * 2), orders: Math.round(v.orders * 1.4) }) },
  { name: "Free delivery from $50", about: "Fewer orders pay delivery, baskets grow a little", apply: (v) => ({ ...v, paidDeliveryShare: Math.round(v.paidDeliveryShare * 0.5), aov: Math.round(v.aov * 1.1) }) },
  { name: "VAT registered", about: "11% of every price goes to VAT", apply: (v) => ({ ...v, vatOn: 1 }) },
];

function WhatIf() {
  const [base, setBase] = useState<Base | null>(null);
  const [v, setV] = useState<V | null>(null);
  const [saved, setSaved] = useState<{ name: string; values: V }[]>([]);
  const [err, setErr] = useState("");
  useEffect(() => { api<{ baseline: Base; saved: { name: string; values: V }[] }>("whatif", "", "").then((d) => { setBase(d.baseline); setV(fromBase(d.baseline)); setSaved(d.saved); }).catch((e) => setErr(e.message)); }, []);
  const b0 = useMemo(() => (base ? fromBase(base) : null), [base]);
  const pb = useMemo(() => (b0 ? project(b0) : null), [b0]);
  const pv = useMemo(() => (v ? project(v) : null), [v]);
  if (!base || !v || !b0 || !pb || !pv) return <Loading err={err} />;
  const set = (k: string, x: number) => setV({ ...v, [k]: x });
  const keep = async () => {
    const name = prompt("Name this scenario");
    if (!name) return;
    const next = [...saved.filter((s) => s.name !== name), { name, values: v }];
    setSaved(next);
    await post({ action: "whatif", saved: next }).catch(() => {});
  };
  // Chart: cumulative profit, today vs scenario.
  const all = [...pb.months, ...pv.months].map((x) => x.cum);
  const lo = Math.min(0, ...all), hi = Math.max(1, ...all);
  const X = (t: number) => 50 + ((t - 1) / 11) * 560, Y = (n: number) => 210 - ((n - lo) / (hi - lo)) * 180;
  const path = (p: typeof pv) => p.months.map((x) => `${X(x.t)},${Y(x.cum)}`).join(" ");
  const groups = [...new Set(FIELDS.map((f) => f.group))];
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        {base.fromBooks ? `Today = the last ${base.months} months in the books (${base.orders} delivered orders), per month.` : `The books hold only ${base.orders} delivered orders, so “today” mixes the shop's settings with assumptions. Change the figures to your own.`} Change any figure, or start from a preset.
      </p>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => <button key={p.name} title={p.about} onClick={() => setV(p.apply(b0))} className={btn2}>{p.name}</button>)}
        <button onClick={() => setV(b0)} className={btn2}>Back to today</button>
        <button onClick={keep} className={btn}>Save scenario</button>
        {saved.map((s) => <button key={s.name} onClick={() => setV(s.values)} className="rounded-full bg-brand-50 px-3 py-1.5 text-sm">{s.name}</button>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
        <section className={card}>
          {groups.map((g) => (
            <div key={g} className="mb-3">
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">{g}</p>
              {FIELDS.filter((f) => f.group === g).map((f) => {
                const changed = Math.abs((v[f.k] ?? 0) - (b0[f.k] ?? 0)) > 1e-9;
                return (
                  <label key={f.k} className="flex items-center justify-between gap-2 py-1 text-sm" title={f.help}>
                    <span>{f.label}{changed && <span className="ml-1 text-xs text-muted">(today {f.unit === "$" ? m(b0[f.k]) : `${Math.round(b0[f.k] * 10) / 10}${f.unit}`})</span>}</span>
                    <input type="number" step={f.step} value={Math.round((v[f.k] ?? 0) * 100) / 100} onChange={(e) => set(f.k, Number(e.target.value) || 0)} className={`${inp} w-24 text-right ${changed ? "border-brand-500 bg-brand-50" : ""}`} />
                  </label>
                );
              })}
            </div>
          ))}
        </section>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Profit over 12 months", m0(pv.year), pv.year - pb.year],
              ["Revenue over 12 months", m0(pv.revenue), pv.revenue - pb.revenue],
              ["Earned per order", m(pv.perOrder), pv.perOrder - pb.perOrder],
              ["Break-even orders a month", Number.isFinite(pv.breakEven) ? Math.ceil(pv.breakEven).toLocaleString("en-US") : "never", Number.isFinite(pv.breakEven) && Number.isFinite(pb.breakEven) ? pb.breakEven - pv.breakEven : 0],
            ].map(([l, val, diff]) => (
              <div key={l as string} className="rounded-xl bg-white p-4 shadow-sm">
                <p className="text-xs text-muted">{l}</p><p className="mt-1 text-xl font-semibold">{val}</p>
                {Math.abs(diff as number) > 0.005 && <p className={`text-xs font-semibold ${(diff as number) > 0 ? "text-brand-600" : "text-sale"}`}>{(diff as number) > 0 ? "▲ better" : "▼ worse"} than today{l === "Break-even orders a month" ? ` by ${Math.abs(Math.round(diff as number))}` : ` by ${l === "Earned per order" ? m(Math.abs(diff as number)) : m0(Math.abs(diff as number))}`}</p>}
              </div>
            ))}
          </div>
          <section className={card}>
            <h2 className="font-semibold">Cumulative profit: scenario vs today</h2>
            <svg viewBox="0 0 700 240" className="mt-2 w-full" role="img" aria-label="Cumulative profit over 12 months, scenario against today">
              {[lo, (lo + hi) / 2, hi].map((t) => <g key={t}><line x1="50" x2="610" y1={Y(t)} y2={Y(t)} stroke="#eee" /><text x="44" y={Y(t) + 4} fontSize="11" textAnchor="end" fill="#888">{m0(t)}</text></g>)}
              {lo < 0 && <line x1="50" x2="610" y1={Y(0)} y2={Y(0)} stroke="#999" />}
              <polyline points={path(pb)} fill="none" stroke="#b5b5b5" strokeWidth="2" />
              <polyline points={path(pv)} fill="none" stroke="#0b7a5a" strokeWidth="3" />
              <text x="616" y={Y(pb.months[11].cum) + 4} fontSize="11" fill="#888">Today {m0(pb.months[11].cum)}</text>
              <text x="616" y={Y(pv.months[11].cum) + 4} fontSize="11" fill="#0b7a5a" fontWeight="600">Scenario {m0(pv.months[11].cum)}</text>
              {pv.months.map((x) => <text key={x.t} x={X(x.t)} y="232" fontSize="10" textAnchor="middle" fill="#888">{x.t}</text>)}
            </svg>
          </section>
          <section className={card}>
            <div className="mb-2 flex justify-between"><h2 className="font-semibold">Month by month (scenario)</h2><button className={btn2} onClick={() => csv("what-if.csv", [["Month", "Orders", "Revenue", "Gross profit", "Delivery income", "SuperPrime", "Courier", "Ads", "Other costs", "Profit", "Cumulative"], ...pv.months.map((x) => [x.t, Math.round(x.orders), x.revenue.toFixed(2), x.gp.toFixed(2), x.delivery.toFixed(2), x.prime.toFixed(2), x.courier.toFixed(2), v.ads, v.fixed, x.profit.toFixed(2), x.cum.toFixed(2)])])}>Export CSV</button></div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-right text-xs text-muted"><tr><th className="py-1 text-left">Month</th><th>Orders</th><th>Revenue</th><th>Gross profit</th><th>Delivery</th><th>SuperPrime</th><th>Courier</th><th>Ads + other</th><th>Profit</th><th>Cumulative</th></tr></thead>
                <tbody className="divide-y divide-line text-right">{pv.months.map((x) => <tr key={x.t}><td className="py-1 text-left">{x.t}</td><td>{Math.round(x.orders)}</td><td>{m0(x.revenue)}</td><td>{m0(x.gp)}</td><td>{m0(x.delivery)}</td><td>{m0(x.prime)}</td><td>−{m0(x.courier)}</td><td>−{m0(v.ads + v.fixed)}</td><td className={`font-semibold ${x.profit < 0 ? "text-sale" : ""}`}>{m0(x.profit)}</td><td>{m0(x.cum)}</td></tr>)}</tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">Earned per order = product margin (after refunds) + delivery fee paid − courier cost (including refused deliveries). Break-even = (ads + other costs − SuperPrime fees) ÷ earned per order. Amounts are net of VAT when VAT is on.</p>
          </section>
        </div>
      </div>
    </div>
  );
}

// ── Chart of accounts ──
function Chart({ chart, onChange }: { chart: Account[]; onChange: () => void }) {
  const [edit, setEdit] = useState<Account | null>(null);
  const [q, setQ] = useState("");
  const save = async () => { try { await post({ action: "account", ...edit }); setEdit(null); onChange(); } catch (e) { alert((e as Error).message); } };
  const CLASS = ["", "1 · Capital", "2 · Fixed assets", "3 · Inventories", "4 · Third parties", "5 · Financial", "6 · Expenses", "7 · Revenue"];
  const list = chart.filter((a) => !q || `${a.code} ${a.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className={card}>
      <div className="mb-3 flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search accounts" className={`${inp} w-56`} />
        <button className={btn} onClick={() => setEdit({ code: "", name: "", type: "expense" })}>+ Add account</button>
        <button className={btn2} onClick={() => csv("chart-of-accounts.csv", [["Code", "Name", "Type"], ...chart.map((a) => [a.code, a.name, a.type])])}>Export CSV</button>
      </div>
      {edit && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-brand-50 p-3 text-sm">
          <input value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.replace(/\D/g, "") })} placeholder="Number" className={`${inp} w-24`} />
          <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Name" className={`${inp} w-72`} />
          <select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })} className={inp}>{["asset", "liability", "equity", "income", "expense"].map((t) => <option key={t}>{t}</option>)}</select>
          <label className="flex items-center gap-1"><input type="checkbox" checked={!!edit.hidden} onChange={(e) => setEdit({ ...edit, hidden: e.target.checked })} /> Hide</label>
          <button className={btn} disabled={!edit.code || !edit.name} onClick={save}>Save</button><button className={btn2} onClick={() => setEdit(null)}>Cancel</button>
        </div>
      )}
      <table className="w-full text-sm">
        <tbody className="divide-y divide-line">
          {list.map((a, i) => (
            <tr key={a.code} className={a.hidden ? "opacity-40" : ""}>
              <td className="py-1.5 font-mono">{(i === 0 || list[i - 1].code[0] !== a.code[0]) && <span className="mr-2 block text-[11px] font-sans font-bold uppercase text-muted">{CLASS[Number(a.code[0])]}</span>}{a.code}</td>
              <td>{a.name}{a.custom && <span className="ml-1 text-xs text-muted">(added)</span>}</td><td className="text-xs text-muted">{a.type}</td>
              <td className="text-right"><button className="text-xs underline" onClick={() => setEdit(a)}>edit</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ── Settings ──
type S = { vatOn: boolean; vatRate: number; supplierVat: boolean; lbpRate: number; startDate: string; lockDate: string; payFrom: "cash" | "bank"; company: string; map: Record<string, string> };
function Settings({ chart, onChange }: { chart: Account[]; onChange: () => void }) {
  const [s, setS] = useState<S | null>(null);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  useEffect(() => { api<{ settings: S; mapKeys: Record<string, string> }>("settings", "", "").then((d) => { setS(d.settings); setKeys(d.mapKeys); }).catch(() => {}); }, []);
  if (!s) return <Loading err="" />;
  const save = async () => { setMsg(""); try { await post({ action: "settings", settings: s }); setMsg("Saved. Press “Post all orders now” to re-post orders with the new settings."); onChange(); } catch (e) { setMsg((e as Error).message); } };
  const row = (label: string, el: React.ReactNode, help?: string) => <label className="grid gap-1 py-2 text-sm sm:grid-cols-[260px_1fr] sm:items-center"><span>{label}{help && <span className="block text-xs text-muted">{help}</span>}</span>{el}</label>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card}>
        <h2 className="mb-2 font-semibold">Books</h2>
        {row("Company name on reports", <input value={s.company} onChange={(e) => setS({ ...s, company: e.target.value })} className={inp} />)}
        {row("VAT registered", <input type="checkbox" checked={s.vatOn} onChange={(e) => setS({ ...s, vatOn: e.target.checked })} />, "Splits VAT out of every sale (shelf prices include VAT)")}
        {row("VAT rate %", <input type="number" value={s.vatRate} onChange={(e) => setS({ ...s, vatRate: Number(e.target.value) })} className={`${inp} w-24`} />)}
        {row("Supplier invoices include VAT", <input type="checkbox" checked={s.supplierVat} onChange={(e) => setS({ ...s, supplierVat: e.target.checked })} />, "Recover the VAT on goods bought (4426)")}
        {row("LBP per USD", <input type="number" value={s.lbpRate} onChange={(e) => setS({ ...s, lbpRate: Number(e.target.value) })} className={`${inp} w-32`} />, "For VAT returns and LBP reports")}
        {row("Pay the supplier from", <select value={s.payFrom} onChange={(e) => setS({ ...s, payFrom: e.target.value as S["payFrom"] })} className={inp}><option value="cash">Cash on hand</option><option value="bank">Bank</option></select>)}
        {row("Start the books on", <input type="date" value={s.startDate} onChange={(e) => setS({ ...s, startDate: e.target.value })} className={inp} />, "Orders placed before this date aren't posted")}
        {row("Lock the books up to", <input type="date" value={s.lockDate} onChange={(e) => setS({ ...s, lockDate: e.target.value })} className={inp} />, "Closed periods: nothing on or before this date can change")}
      </section>
      <section className={card}>
        <h2 className="mb-2 font-semibold">Which account each posting uses</h2>
        {Object.entries(keys).map(([k, label]) => row(label, <select value={s.map[k]} onChange={(e) => setS({ ...s, map: { ...s.map, [k]: e.target.value } })} className={inp}>{chart.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select>))}
      </section>
      <div className="lg:col-span-2"><button className={btn} onClick={save}>Save settings</button>{msg && <span className="ml-3 text-sm">{msg}</span>}</div>
    </div>
  );
}
