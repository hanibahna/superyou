import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { adminGuard, currentAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import {
  accountLedger, balanceSheet, balances, day, deleteEntry, getChart, getEntry, getLedgerSettings, incomeStatement, listEntries,
  MAP_KEYS, saveAccount, saveEntry, saveLedgerSettings, syncAll, vatReport, type Entry,
} from "@/lib/ledger";

export const maxDuration = 300;

const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const yearStart = () => `${day(Date.now()).slice(0, 4)}-01-01`;

export async function GET(req: NextRequest) {
  const denied = await adminGuard("settings");
  if (denied) return denied;
  const q = req.nextUrl.searchParams;
  const view = q.get("view") ?? "overview";
  const from = dateRe.test(q.get("from") ?? "") ? q.get("from")! : yearStart();
  const to = dateRe.test(q.get("to") ?? "") ? q.get("to")! : day(Date.now());
  const [s, chart] = await Promise.all([getLedgerSettings(), getChart()]);

  if (view === "settings") return NextResponse.json({ settings: s, chart, mapKeys: MAP_KEYS, lastSync: await db.cmd<string | null>(["GET", "acct:lastsync"]) });
  if (view === "chart") return NextResponse.json({ chart });

  const period = await listEntries(from, to);
  if (view === "journal") return NextResponse.json({ entries: period.slice().reverse(), chart });
  if (view === "ledger") {
    const code = q.get("account") ?? s.map.cash;
    const before = await listEntries("2000-01-01", prevDay(from));
    const opening = before.reduce((x, e) => x + e.lines.filter((l) => l.a === code).reduce((y, l) => y + l.d - l.c, 0), 0);
    return NextResponse.json({ code, opening: Math.round(opening * 100) / 100, rows: accountLedger(period, code, opening), chart });
  }
  if (view === "trial") return NextResponse.json({ rows: balances(period, chart) });
  if (view === "pl") return NextResponse.json(incomeStatement(balances(period, chart)));
  if (view === "bs") return NextResponse.json(balanceSheet(balances(await listEntries("2000-01-01", to), chart)));
  if (view === "vat") return NextResponse.json({ ...vatReport(period, s), vatOn: s.vatOn, rate: s.vatRate, lbpRate: s.lbpRate });
  if (view === "whatif") return NextResponse.json({ baseline: await baseline(), saved: JSON.parse((await db.cmd<string | null>(["GET", "acct:whatif"])) ?? "[]") });

  // Overview: this period's results, cash position and what's owed.
  const pl = incomeStatement(balances(period, chart));
  const all = balances(await listEntries("2000-01-01", to), chart);
  const bal = (code: string) => all.find((b) => b.code === code)?.balance ?? 0;
  const months = monthly(period);
  return NextResponse.json({
    pl, months,
    cash: Math.round((bal(s.map.cash) + bal("5302") + bal(s.map.bank) + bal("5122") + bal("5131")) * 100) / 100,
    courierHolds: bal(s.map.courier), supplierOwed: -bal(s.map.supplier), customersOwe: bal(s.map.customers), giftCards: -bal(s.map.giftCards),
    vat: vatReport(period, s), vatOn: s.vatOn, entries: period.length, lastSync: await db.cmd<string | null>(["GET", "acct:lastsync"]),
  });
}

function prevDay(d: string) { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); }

function monthly(entries: Entry[]) {
  const m = new Map<string, { income: number; expense: number }>();
  for (const e of entries) {
    const k = e.date.slice(0, 7);
    const x = m.get(k) ?? { income: 0, expense: 0 };
    for (const l of e.lines) { if (l.a.startsWith("7")) x.income += l.c - l.d; if (l.a.startsWith("6")) x.expense += l.d - l.c; }
    m.set(k, x);
  }
  return [...m].sort().map(([month, x]) => ({ month, income: Math.round(x.income * 100) / 100, expense: Math.round(x.expense * 100) / 100, result: Math.round((x.income - x.expense) * 100) / 100 }));
}

/** Today's business from the books (last 90 days, per month), as the starting point of the what-if analysis. */
async function baseline() {
  const s = await getLedgerSettings();
  const to = day(Date.now());
  const fromD = new Date(); fromD.setUTCDate(fromD.getUTCDate() - 90);
  const entries = await listEntries(day(fromD), to);
  const sales = entries.filter((e) => e.auto && e.id.endsWith(":sale") && !e.memo.startsWith("Gift card"));
  const first = entries[0]?.date;
  const months = first ? Math.max(1, (Date.parse(to) - Date.parse(first)) / (30.4 * 86400_000)) : 1;
  const sum = (pred: (a: string) => boolean, side: "d" | "c") => entries.reduce((x, e) => x + e.lines.filter((l) => pred(l.a)).reduce((y, l) => y + (side === "d" ? l.d - l.c : l.c - l.d), 0), 0);
  const goodsNet = sum((a) => a === s.map.sales, "c") - sum((a) => a === s.map.discounts, "d");
  const cogs = sum((a) => a === s.map.purchases, "d");
  const deliveryNet = sum((a) => a === s.map.delivery, "c");
  const primeNet = sum((a) => a === s.map.prime, "c");
  const ads = sum((a) => a.startsWith("623"), "d");
  const courier = sum((a) => a === s.map.courierCost, "d");
  const fixed = sum((a) => a.startsWith("6") && a !== s.map.purchases && !a.startsWith("603") && !a.startsWith("623") && a !== s.map.courierCost, "d");
  const n = sales.length;
  const vatF = s.vatOn ? 1 + s.vatRate / 100 : 1;
  const { getSettings } = await import("@/lib/site-store");
  const { getGrowth } = await import("@/lib/growth-store");
  const [site, growth] = await Promise.all([getSettings(), getGrowth()]);
  const members = Number((await db.cmd<number>(["SCARD", "prime:members"])) ?? 0);
  return {
    fromBooks: n >= 5, orders: n, months: Math.round(months * 10) / 10,
    ordersPerMonth: Math.round((n / months) * 10) / 10,
    aov: n ? Math.round(((goodsNet * vatF) / n) * 100) / 100 : 45,
    marginPct: goodsNet > 0 ? Math.round(((goodsNet - cogs) / goodsNet) * 1000) / 10 : 20,
    deliveryFee: site.delivery.fee, freeFrom: site.delivery.freeThreshold,
    paidDeliveryShare: n ? Math.min(100, Math.round(((deliveryNet * vatF) / site.delivery.fee / n) * 100)) : 70,
    courierCost: n ? Math.round((courier / n) * 100) / 100 : site.delivery.fee,
    primeMembers: members, primePrice: growth.prime.monthlyPrice, primeIncome: Math.round((primeNet / months) * 100) / 100,
    adsPerMonth: Math.round((ads / months) * 100) / 100, fixedPerMonth: Math.round((fixed / months) * 100) / 100,
    vatOn: s.vatOn, vatRate: s.vatRate,
  };
}

const lineSchema = z.object({ a: z.string().regex(/^\d{2,8}$/), d: z.number().min(0).max(1e9), c: z.number().min(0).max(1e9), party: z.string().max(80).optional() });
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("entry"), id: z.string().max(40).optional(), date: z.string().regex(dateRe), ref: z.string().max(60), memo: z.string().min(1).max(300), lines: z.array(lineSchema).min(2).max(40) }),
  z.object({ action: z.literal("delete"), id: z.string().max(80) }),
  z.object({ action: z.literal("account"), code: z.string().regex(/^\d{2,8}$/), name: z.string().min(1).max(80), type: z.enum(["equity", "asset", "liability", "expense", "income"]), hidden: z.boolean().optional() }),
  z.object({
    action: z.literal("settings"),
    settings: z.object({
      vatOn: z.boolean(), vatRate: z.number().min(0).max(50), supplierVat: z.boolean(), lbpRate: z.number().min(1).max(10_000_000),
      startDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/), lockDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/), payFrom: z.enum(["cash", "bank"]), company: z.string().max(120),
      map: z.record(z.string(), z.string().regex(/^\d{2,8}$/)),
    }),
  }),
  z.object({ action: z.literal("whatif"), saved: z.array(z.object({ name: z.string().min(1).max(60), values: z.record(z.string(), z.number()) })).max(30) }),
]);

export async function POST(req: NextRequest) {
  const denied = await adminGuard("settings");
  if (denied) return denied;
  const me = await currentAdmin();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Check the form" }, { status: 400 });
  const b = p.data;
  try {
    if (b.action === "sync") return NextResponse.json(await syncAll());
    if (b.action === "entry") {
      const old = b.id ? await getEntry(b.id) : null;
      if (old?.auto) throw new Error("Automatic entries change with their order. Edit the order, or add a correcting entry.");
      const s = await getLedgerSettings();
      const e = await saveEntry({ id: old?.id ?? `m:${b.date.replace(/-/g, "")}:${randomBytes(3).toString("hex")}`, date: b.date, ref: b.ref, memo: b.memo, lines: b.lines, auto: false, createdAt: old?.createdAt ?? new Date().toISOString(), by: me?.name ?? "admin", rate: s.lbpRate }, s);
      return NextResponse.json({ ok: true, entry: e });
    }
    if (b.action === "delete") {
      const e = await getEntry(b.id);
      if (e?.auto) throw new Error("Automatic entries can't be deleted: they follow their order.");
      await deleteEntry(b.id);
      return NextResponse.json({ ok: true });
    }
    if (b.action === "account") { await saveAccount({ code: b.code, name: b.name, type: b.type, hidden: b.hidden }); return NextResponse.json({ ok: true }); }
    if (b.action === "settings") {
      const cur = await getLedgerSettings();
      await saveLedgerSettings({ ...cur, ...b.settings, map: { ...cur.map, ...b.settings.map } });
      return NextResponse.json({ ok: true });
    }
    if (b.action === "whatif") { await db.cmd(["SET", "acct:whatif", JSON.stringify(b.saved)]); return NextResponse.json({ ok: true }); }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
