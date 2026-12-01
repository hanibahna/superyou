import "server-only";

// Accounting (general ledger) on the Lebanese chart of accounts: the unified plan required by
// Law 27/1980 and Decree 4665/1983, built on the French plan (classes 1–7). Books are kept in USD,
// with the LBP counter-value at the rate set in Accounting → Settings for VAT returns.
//
// Every order posts its own entries automatically (sale on delivery, cost of goods owed to the supplier,
// courier cost, cash held by the courier, cash handed over, supplier paid, refunds), keyed by order, so
// re-posting the same order replaces its entries instead of doubling them. Manual entries (rent, salaries,
// ads, capital…) are added in the admin. Entries on or before the lock date never change.
import { db } from "@/lib/db";
import type { Order } from "@/lib/orders";

export type AccountType = "equity" | "asset" | "liability" | "expense" | "income";
export type Account = { code: string; name: string; type: AccountType; custom?: boolean; hidden?: boolean };
export type Line = { a: string; d: number; c: number; party?: string };
export type Entry = { id: string; date: string; ref: string; memo: string; lines: Line[]; auto: boolean; source?: string; createdAt: string; by: string; rate: number };

/** Lebanese plan, classes 1–7 (sub-accounts as commonly used by Lebanese accountants; editable in the admin). */
export const DEFAULT_CHART: Account[] = [
  // Class 1 — Permanent capital
  { code: "101", name: "Capital", type: "equity" },
  { code: "110", name: "Retained earnings (carried forward)", type: "equity" },
  { code: "120", name: "Profit or loss for the year", type: "equity" },
  { code: "160", name: "Long-term loans", type: "liability" },
  // Class 2 — Fixed assets
  { code: "2050", name: "Software, website & app", type: "asset" },
  { code: "2182", name: "Vehicles", type: "asset" },
  { code: "2183", name: "Office & computer equipment", type: "asset" },
  { code: "2818", name: "Accumulated depreciation", type: "asset" },
  // Class 3 — Inventories
  { code: "370", name: "Merchandise inventory", type: "asset" },
  // Class 4 — Third parties
  { code: "4011", name: "Suppliers – NeoVitale", type: "liability" },
  { code: "4018", name: "Suppliers – other", type: "liability" },
  { code: "408", name: "Suppliers – invoices to receive", type: "liability" },
  { code: "4111", name: "Customers", type: "asset" },
  { code: "4191", name: "Gift cards & customer advances", type: "liability" },
  { code: "421", name: "Staff – salaries payable", type: "liability" },
  { code: "431", name: "NSSF (social security) payable", type: "liability" },
  { code: "4423", name: "VAT payable", type: "liability" },
  { code: "4424", name: "VAT credit to carry forward", type: "asset" },
  { code: "4426", name: "VAT recoverable (on purchases)", type: "asset" },
  { code: "4427", name: "VAT collected (on sales)", type: "liability" },
  { code: "444", name: "Income tax payable", type: "liability" },
  { code: "455", name: "Partners' current accounts", type: "liability" },
  { code: "4671", name: "Courier – cash held & fees", type: "asset" },
  { code: "4672", name: "Card & Whish payments in transit", type: "asset" },
  { code: "486", name: "Prepaid expenses", type: "asset" },
  // Class 5 — Financial
  { code: "5121", name: "Bank – USD", type: "asset" },
  { code: "5122", name: "Bank – LBP", type: "asset" },
  { code: "5131", name: "Whish wallet", type: "asset" },
  { code: "5301", name: "Cash on hand – USD", type: "asset" },
  { code: "5302", name: "Cash on hand – LBP", type: "asset" },
  { code: "580", name: "Internal transfers", type: "asset" },
  // Class 6 — Expenses
  { code: "6011", name: "Purchases of merchandise", type: "expense" },
  { code: "6037", name: "Change in merchandise inventory", type: "expense" },
  { code: "6061", name: "Packaging & supplies", type: "expense" },
  { code: "6132", name: "Rent", type: "expense" },
  { code: "6226", name: "Professional fees (accounting, legal)", type: "expense" },
  { code: "6231", name: "Advertising – Meta (Instagram, Facebook)", type: "expense" },
  { code: "6232", name: "Advertising – Google, TikTok & influencers", type: "expense" },
  { code: "6241", name: "Delivery & courier costs", type: "expense" },
  { code: "6261", name: "Telecom, WhatsApp & SMS", type: "expense" },
  { code: "6262", name: "Software, hosting & AI", type: "expense" },
  { code: "627", name: "Bank & payment fees", type: "expense" },
  { code: "641", name: "Salaries", type: "expense" },
  { code: "645", name: "NSSF contributions", type: "expense" },
  { code: "6611", name: "Interest", type: "expense" },
  { code: "666", name: "Exchange losses", type: "expense" },
  { code: "681", name: "Depreciation", type: "expense" },
  { code: "695", name: "Income tax", type: "expense" },
  // Class 7 — Revenue
  { code: "7011", name: "Sales of merchandise", type: "income" },
  { code: "7061", name: "SuperPrime memberships", type: "income" },
  { code: "7062", name: "Services & consultations", type: "income" },
  { code: "7085", name: "Delivery fees charged", type: "income" },
  { code: "7091", name: "Sales returns & refunds", type: "income" },
  { code: "7097", name: "Discounts granted", type: "income" },
  { code: "758", name: "Other income", type: "income" },
  { code: "766", name: "Exchange gains", type: "income" },
];

/** Which account each automatic posting uses (changeable in Settings). */
export const MAP_KEYS = {
  customers: "Customers", sales: "Sales of merchandise", prime: "SuperPrime memberships", delivery: "Delivery fees charged",
  discounts: "Discounts granted", returns: "Sales returns & refunds", vatOut: "VAT collected", vatIn: "VAT recoverable",
  purchases: "Purchases of merchandise", supplier: "Supplier (NeoVitale)", courierCost: "Courier cost", courier: "Courier – cash held",
  cash: "Cash (COD handed over, cash refunds)", bank: "Bank / card & Whish received", giftCards: "Gift cards outstanding",
} as const;
export type MapKey = keyof typeof MAP_KEYS;

export type LedgerSettings = {
  vatOn: boolean; vatRate: number; supplierVat: boolean;
  lbpRate: number; startDate: string; lockDate: string; payFrom: "cash" | "bank"; company: string;
  map: Record<MapKey, string>;
};
export const defaultLedgerSettings: LedgerSettings = {
  vatOn: false, vatRate: 11, supplierVat: false, lbpRate: 89500, startDate: "", lockDate: "", payFrom: "cash", company: "SuperYou",
  map: {
    customers: "4111", sales: "7011", prime: "7061", delivery: "7085", discounts: "7097", returns: "7091", vatOut: "4427", vatIn: "4426",
    purchases: "6011", supplier: "4011", courierCost: "6241", courier: "4671", cash: "5301", bank: "5121", giftCards: "4191",
  },
};

const K = { settings: "acct:settings", chart: "acct:chart", index: "acct:je", entry: (id: string) => `acct:je:${id}`, byOrder: (id: string) => `acct:o:${id}` };
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Beirut calendar date of a timestamp. */
export const day = (iso: string | number | Date) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Beirut" });
const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);

// ── Settings & chart ────────────────────────────────────

export async function getLedgerSettings(): Promise<LedgerSettings> {
  const raw = await db.cmd<string | null>(["GET", K.settings]).catch(() => null);
  const s = raw ? (JSON.parse(raw) as Partial<LedgerSettings>) : {};
  return { ...defaultLedgerSettings, ...s, map: { ...defaultLedgerSettings.map, ...(s.map ?? {}) } };
}
export async function saveLedgerSettings(s: LedgerSettings) {
  await db.cmd(["SET", K.settings, JSON.stringify(s)]);
}

export async function getChart(): Promise<Account[]> {
  const raw = await db.cmd<string | null>(["GET", K.chart]).catch(() => null);
  const saved = raw ? (JSON.parse(raw) as Account[]) : [];
  const byCode = new Map(DEFAULT_CHART.map((a) => [a.code, a]));
  for (const a of saved) byCode.set(a.code, a);
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}
/** Saves only what differs from the default plan (renamed, hidden or added accounts). */
export async function saveAccount(a: Account) {
  const raw = await db.cmd<string | null>(["GET", K.chart]).catch(() => null);
  const saved = (raw ? (JSON.parse(raw) as Account[]) : []).filter((x) => x.code !== a.code);
  saved.push({ ...a, custom: !DEFAULT_CHART.some((x) => x.code === a.code) });
  await db.cmd(["SET", K.chart, JSON.stringify(saved)]);
}

// ── Entries ─────────────────────────────────────────────

export function balanced(lines: Line[]) {
  const d = lines.reduce((s, l) => s + l.d, 0), c = lines.reduce((s, l) => s + l.c, 0);
  return Math.abs(d - c) < 0.005;
}
const clean = (lines: Line[]) => lines.map((l) => ({ ...l, d: r2(l.d), c: r2(l.c) })).filter((l) => l.d > 0 || l.c > 0);

export async function getEntry(id: string) {
  const raw = await db.cmd<string | null>(["GET", K.entry(id)]);
  return raw ? (JSON.parse(raw) as Entry) : null;
}

/** Add or replace an entry. Refused when it doesn't balance or touches a locked period. */
export async function saveEntry(e: Entry, s?: LedgerSettings) {
  const st = s ?? (await getLedgerSettings());
  e.lines = clean(e.lines);
  if (!e.lines.length) throw new Error("The entry has no amounts.");
  if (!balanced(e.lines)) throw new Error("Debits and credits must be equal.");
  if (st.lockDate && e.date <= st.lockDate) throw new Error(`The books are locked up to ${st.lockDate}.`);
  const old = await getEntry(e.id);
  if (old && st.lockDate && old.date <= st.lockDate) throw new Error(`This entry is in the locked period (up to ${st.lockDate}).`);
  await db.pipeline([["SET", K.entry(e.id), JSON.stringify(e)], ["ZADD", K.index, ms(e.date), e.id]]);
  return e;
}

export async function deleteEntry(id: string, s?: LedgerSettings) {
  const st = s ?? (await getLedgerSettings());
  const e = await getEntry(id);
  if (!e) return;
  if (st.lockDate && e.date <= st.lockDate) throw new Error(`This entry is in the locked period (up to ${st.lockDate}).`);
  await db.pipeline([["DEL", K.entry(id)], ["ZREM", K.index, id]]);
}

/** Entries between two dates (inclusive, YYYY-MM-DD), oldest first. */
export async function listEntries(from = "2000-01-01", to = "2100-12-31"): Promise<Entry[]> {
  const ids = (await db.cmd<string[]>(["ZRANGEBYSCORE", K.index, ms(from) - 1, ms(to) + 1])) ?? [];
  const out: Entry[] = [];
  for (let i = 0; i < ids.length; i += 300) {
    const raws = await db.pipeline(ids.slice(i, i + 300).map((id) => ["GET", K.entry(id)]));
    for (const r of raws) if (r) out.push(JSON.parse(r as string) as Entry);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

// ── Automatic postings from orders ──────────────────────

type Cash = { amount: number; at: string; courier: string; settledAt?: string };

const historyAt = (o: Order, status: string) => o.history?.find((h) => h.status === status)?.at;
const deliveredAt = (o: Order) => o.fulfil?.deliveredAt ?? historyAt(o, "delivered") ?? (o.status === "delivered" || o.status === "returned" ? o.history?.at(-1)?.at ?? o.createdAt : undefined);
const prepaid = (o: Order) => o.paymentMethod !== "cod";
const paidAt = (o: Order) => (prepaid(o) && !["awaiting_payment", "payment_failed", "cancelled"].includes(o.status) ? historyAt(o, "paid") ?? o.createdAt : undefined);

/** What the supplier is owed for an order: the amount fixed at delivery, else the internal cost sheet. */
async function goodsCost(o: Order): Promise<number> {
  if (o.fulfil?.payable != null) return o.fulfil.payable;
  const { buildSheet } = await import("@/lib/order-internal");
  const sh = await buildSheet(o);
  return r2(sh.cost - sh.courierCost);
}

/** The entries an order should have right now (empty for test orders and orders before the start date). */
export async function orderEntries(o: Order, s: LedgerSettings, cash?: Cash | null, courierFee = 4): Promise<Entry[]> {
  if (o.test) return [];
  if (s.startDate && day(o.createdAt) < s.startDate) return [];
  const M = s.map;
  const now = new Date().toISOString();
  const base = (key: string, date: string, ref: string, memo: string, lines: Line[]): Entry => ({ id: `o:${o.id}:${key}`, date: day(date), ref, memo, lines, auto: true, source: o.id, createdAt: now, by: "auto", rate: s.lbpRate });
  const who = `${o.customer.firstName} ${o.customer.lastName}`.trim();
  // Shelf prices include VAT (as Lebanese consumer prices do): VAT is the part of each amount above its net.
  const vatPart = (gross: number) => (s.vatOn ? gross - gross / (1 + s.vatRate / 100) : 0);
  const net = (gross: number) => (s.vatOn ? gross / (1 + s.vatRate / 100) : gross);
  const out: Entry[] = [];
  const paid = paidAt(o);
  const gc = o.giftCard?.amount ?? 0;

  // Money in for card / Whish orders (cash-on-delivery money comes in through the courier, below).
  if (paid && o.total > 0) out.push(base("receipt", paid, o.id, `Payment received (${o.paymentMethod}) – ${who}`, [{ a: M.bank, d: o.total, c: 0 }, { a: M.customers, d: 0, c: o.total, party: who }]));

  // A gift card bought on the site: money owed back in goods, no sale yet (VAT is due when it's spent).
  if (o.giftCardPurchase) {
    const when = paid ?? deliveredAt(o);
    if (when) out.push(base("sale", when, o.id, `Gift card sold – ${o.giftCardPurchase.recipient}`, [{ a: M.customers, d: o.total + gc, c: 0, party: who }, { a: M.giftCards, d: 0, c: o.total + gc }]));
  } else {
    const delivered = deliveredAt(o);
    if (delivered) {
      const value = r2(o.total + gc);
      const goods = r2(o.lines.filter((l) => l.productId !== "superprime").reduce((x, l) => x + l.lineTotal, 0));
      const prime = r2(o.lines.filter((l) => l.productId === "superprime").reduce((x, l) => x + l.lineTotal, 0));
      const delivery = r2(o.delivery ?? 0);
      const vat = r2(vatPart(value));
      const nGoods = r2(net(goods)), nPrime = r2(net(prime)), nDel = r2(net(delivery));
      // Discount net = whatever balances the entry, so rounding never leaves it off by a cent.
      const nDisc = r2(nGoods + nPrime + nDel + vat - value);
      out.push(base("sale", delivered, o.id, `Sale delivered – ${who}`, [
        { a: M.customers, d: o.total, c: 0, party: who },
        ...(gc > 0 ? [{ a: M.giftCards, d: gc, c: 0 }] : []),
        ...(nDisc > 0 ? [{ a: M.discounts, d: nDisc, c: 0 }] : nDisc < 0 ? [{ a: M.discounts, d: 0, c: -nDisc }] : []),
        { a: M.sales, d: 0, c: nGoods },
        ...(nPrime > 0 ? [{ a: M.prime, d: 0, c: nPrime }] : []),
        ...(nDel > 0 ? [{ a: M.delivery, d: 0, c: nDel }] : []),
        ...(vat > 0 ? [{ a: M.vatOut, d: 0, c: vat }] : []),
      ]));
      // Cost of the goods, owed to the supplier.
      const cost = await goodsCost(o);
      if (cost > 0) {
        const inVat = s.supplierVat && s.vatOn ? r2(cost - cost / (1 + s.vatRate / 100)) : 0;
        out.push(base("cost", delivered, `PO-${o.id.replace(/^SUP-/, "")}`, `Goods for order ${o.id} – supplier`, [
          { a: M.purchases, d: r2(cost - inVat), c: 0 }, ...(inVat > 0 ? [{ a: M.vatIn, d: inVat, c: 0 }] : []), { a: M.supplier, d: 0, c: cost, party: "NeoVitale" },
        ]));
      }
      // The courier's fee for this delivery.
      if (courierFee > 0) out.push(base("courier", delivered, o.id, `Courier fee – ${o.id}`, [{ a: M.courierCost, d: courierFee, c: 0 }, { a: M.courier, d: 0, c: courierFee, party: "Courier" }]));
      // Cash on delivery: the courier now holds the customer's money.
      if (!prepaid(o) && o.total > 0) out.push(base("collect", delivered, o.id, `Cash collected by courier – ${who}`, [{ a: M.courier, d: o.total, c: 0, party: "Courier" }, { a: M.customers, d: 0, c: o.total, party: who }]));
      // Supplier paid.
      if (o.fulfil?.paidAt && cost > 0) {
        const from = s.payFrom === "bank" ? M.bank : M.cash;
        out.push(base("supplierpaid", o.fulfil.paidAt, `PO-${o.id.replace(/^SUP-/, "")}`, `Supplier paid for order ${o.id}`, [{ a: M.supplier, d: cost, c: 0, party: "NeoVitale" }, { a: from, d: 0, c: cost }]));
      }
    }
  }
  // Courier hands the cash over.
  if (cash?.settledAt && cash.amount > 0) out.push(base("settle", cash.settledAt, o.id, `Cash handed over by ${cash.courier}`, [{ a: M.cash, d: cash.amount, c: 0 }, { a: M.courier, d: 0, c: cash.amount, party: "Courier" }]));
  // Refunds: reverse the sale for the refunded part (and its VAT), paid back the way it went out.
  for (const r of o.refunds ?? []) {
    const vat = r2(vatPart(r.amount));
    const to = r.method === "giftcard" ? M.giftCards : r.method === "card" || r.method === "whish" ? M.bank : M.cash;
    out.push(base(`refund:${r.id}`, r.at, o.id, `Refund – ${r.reason || who}`, [{ a: M.returns, d: r2(r.amount - vat), c: 0 }, ...(vat > 0 ? [{ a: M.vatOut, d: vat, c: 0 }] : []), { a: to, d: 0, c: r.amount }]));
  }
  return out;
}

async function cashFor(id: string): Promise<Cash | null> {
  const raw = await db.cmd<string | null>(["HGET", "fulfil:cash", id]).catch(() => null);
  return raw ? (JSON.parse(raw) as Cash) : null;
}
async function courierFee() {
  const { getSettings } = await import("@/lib/site-store");
  return (await getSettings()).delivery.fee;
}

/** Bring one order's automatic entries up to date. Returns how many changed and how many were locked. */
export async function postOrder(o: Order, ctx?: { s?: LedgerSettings; cash?: Cash | null; fee?: number }) {
  const s = ctx?.s ?? (await getLedgerSettings());
  const want = await orderEntries(o, s, ctx?.cash !== undefined ? ctx.cash : await cashFor(o.id), ctx?.fee ?? (await courierFee()));
  const had = (await db.cmd<string[]>(["SMEMBERS", K.byOrder(o.id)])) ?? [];
  let changed = 0, locked = 0, failed = 0;
  const miss = (err: unknown) => { if (/locked/i.test((err as Error).message)) locked++; else { failed++; console.error("[ledger]", o.id, (err as Error).message); } };
  for (const e of want) {
    const old = await getEntry(e.id);
    const same = old && old.date === e.date && JSON.stringify(old.lines) === JSON.stringify(clean(e.lines)) && old.memo === e.memo;
    if (same) continue;
    try { await saveEntry(old ? { ...e, createdAt: old.createdAt } : e, s); changed++; } catch (err) { miss(err); }
  }
  for (const id of had.filter((x) => !want.some((e) => e.id === x))) {
    try { await deleteEntry(id, s); changed++; } catch (err) { miss(err); }
  }
  await db.pipeline([["DEL", K.byOrder(o.id)], ...(want.length ? [["SADD", K.byOrder(o.id), ...want.map((e) => e.id)]] : [])]);
  return { changed, locked, failed };
}

/** Re-post every real order (safe to run any time: unchanged entries are left alone). */
export async function syncAll() {
  const s = await getLedgerSettings();
  const fee = await courierFee();
  const ids = (await db.cmd<string[]>(["ZRANGE", "orders", 0, -1])) ?? [];
  const flat = (await db.cmd<string[] | null>(["HGETALL", "fulfil:cash"])) ?? [];
  const cash = new Map<string, Cash>();
  for (let i = 0; i < flat.length; i += 2) cash.set(flat[i], JSON.parse(flat[i + 1]) as Cash);
  let orders = 0, changed = 0, locked = 0, failed = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const raws = await db.pipeline(ids.slice(i, i + 100).map((id) => ["GET", `order:${id}`]));
    for (const r of raws) {
      if (!r) continue;
      const o = JSON.parse(r as string) as Order;
      const res = await postOrder(o, { s, cash: cash.get(o.id) ?? null, fee });
      orders++; changed += res.changed; locked += res.locked; failed += res.failed;
    }
  }
  await db.cmd(["SET", "acct:lastsync", new Date().toISOString()]);
  return { orders, changed, locked, failed };
}

// ── Reports ─────────────────────────────────────────────

export type Bal = { code: string; name: string; type: AccountType; d: number; c: number; balance: number };

/** Balance per account from the entries given (balance = debit − credit). */
export function balances(entries: Entry[], chart: Account[]): Bal[] {
  const names = new Map(chart.map((a) => [a.code, a]));
  const m = new Map<string, { d: number; c: number }>();
  for (const e of entries) for (const l of e.lines) { const x = m.get(l.a) ?? { d: 0, c: 0 }; x.d += l.d; x.c += l.c; m.set(l.a, x); }
  return [...m].map(([code, x]) => ({ code, name: names.get(code)?.name ?? "(unknown account)", type: names.get(code)?.type ?? "asset", d: r2(x.d), c: r2(x.c), balance: r2(x.d - x.c) }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export function incomeStatement(bals: Bal[]) {
  const income = bals.filter((b) => b.type === "income").map((b) => ({ ...b, amount: r2(-b.balance) }));
  const expense = bals.filter((b) => b.type === "expense").map((b) => ({ ...b, amount: r2(b.balance) }));
  const sales = r2(income.filter((b) => b.code.startsWith("70")).reduce((s, b) => s + b.amount, 0));
  const cogs = r2(expense.filter((b) => b.code.startsWith("601") || b.code.startsWith("603")).reduce((s, b) => s + b.amount, 0));
  const totalIncome = r2(income.reduce((s, b) => s + b.amount, 0));
  const totalExpense = r2(expense.reduce((s, b) => s + b.amount, 0));
  return { income, expense, sales, cogs, gross: r2(sales - cogs), totalIncome, totalExpense, result: r2(totalIncome - totalExpense) };
}

export function balanceSheet(bals: Bal[]) {
  const pl = incomeStatement(bals);
  const assets = bals.filter((b) => b.type === "asset" && Math.abs(b.balance) >= 0.005).map((b) => ({ ...b, amount: b.balance }));
  const liabilities = bals.filter((b) => b.type === "liability" && Math.abs(b.balance) >= 0.005).map((b) => ({ ...b, amount: r2(-b.balance) }));
  const equity = bals.filter((b) => b.type === "equity" && Math.abs(b.balance) >= 0.005).map((b) => ({ ...b, amount: r2(-b.balance) }));
  const tA = r2(assets.reduce((s, b) => s + b.amount, 0));
  const tL = r2(liabilities.reduce((s, b) => s + b.amount, 0));
  const tE = r2(equity.reduce((s, b) => s + b.amount, 0) + pl.result);
  return { assets, liabilities, equity, result: pl.result, totalAssets: tA, totalLiabilities: tL, totalEquity: tE, check: r2(tA - tL - tE) };
}

/** VAT for a period: collected on sales minus recoverable on purchases, in USD and LBP. */
export function vatReport(entries: Entry[], s: LedgerSettings) {
  let out = 0, inn = 0, outL = 0, inL = 0, base = 0;
  for (const e of entries) for (const l of e.lines) {
    if (l.a === s.map.vatOut) { out += l.c - l.d; outL += (l.c - l.d) * (e.rate || s.lbpRate); }
    if (l.a === s.map.vatIn) { inn += l.d - l.c; inL += (l.d - l.c) * (e.rate || s.lbpRate); }
    if (l.a.startsWith("70")) base += l.c - l.d;
  }
  return { taxableSales: r2(base), collected: r2(out), recoverable: r2(inn), due: r2(out - inn), collectedLbp: Math.round(outL), recoverableLbp: Math.round(inL), dueLbp: Math.round(outL - inL) };
}

/** One account's movements with a running balance. */
export function accountLedger(entries: Entry[], code: string, opening = 0) {
  let bal = opening;
  const rows: { id: string; date: string; ref: string; memo: string; party?: string; d: number; c: number; balance: number; auto: boolean }[] = [];
  for (const e of entries) for (const l of e.lines) if (l.a === code) { bal = r2(bal + l.d - l.c); rows.push({ id: e.id, date: e.date, ref: e.ref, memo: e.memo, party: l.party, d: l.d, c: l.c, balance: bal, auto: e.auto }); }
  return rows;
}
