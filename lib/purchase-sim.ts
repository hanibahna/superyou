import "server-only";

// Purchase simulator: what a basket costs the customer and earns us under each pricing scenario,
// without switching anything live. It replays the shop's own pricing rules with the scenario's
// settings: automatic sales, minimum margins, SuperPrice, the WhatsApp price, cart rules and codes,
// Club member price, app first order, welcome code, Subscribe & save, bulk buy, delivery and SuperPrime.
// Approximations (said in the admin): one customer offer at a time (the best of welcome code, app
// first order, Club price, Subscribe & save), and SuperPrice uses the last nightly price check.

import { getIndex } from "@/lib/catalog";
import { floorPrice, type Margins } from "@/lib/margins";
import { priceMatches } from "@/lib/price-match";
import { getScenarios, livePack, type Pack } from "@/lib/pricing-scenarios";
import { deliveryFor, isLive, quote, salePrice, storeDiscounts, type QuoteLine, type Settings } from "@/lib/site";
import { getSettings } from "@/lib/site-store";
import { waTarget } from "@/lib/waprice";
import type { ProductLite } from "@/lib/data/catalog";

export type Customer = {
  prime: "none" | "member" | "join" | "year"; waFirst: boolean; welcome: boolean; club: boolean; appFirst: boolean;
  subscribe: "none" | "first" | "unlocked"; code: string; zone?: string;
};
export const noCustomer: Customer = { prime: "none", waFirst: false, welcome: false, club: false, appFirst: false, subscribe: "none", code: "" };

export type SimLine = { productId: string; name: string; brand: string; qty: number; regular: number; shelf: number; paid: number; cost: number; costKnown: boolean; why: string; marginPct: number };
export type SimResult = {
  scenario: string; lines: SimLine[]; regularTotal: number; subtotal: number; discounts: { name: string; amount: number }[]; discountTotal: number;
  delivery: number; primeFee: number; paid: number; goodsCost: number; courier: number; profit: number; marginPct: number; freeDelivery: boolean;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export type Ctx = { packs: { id: string; name: string; active: boolean; pack: Pack }[]; byId: Map<string, ProductLite>; all: ProductLite[]; pm: Awaited<ReturnType<typeof priceMatches>>; settings: Settings };

export async function loadCtx(): Promise<Ctx> {
  const [sc, live, idx, pm, settings] = await Promise.all([getScenarios(), livePack(), getIndex(), priceMatches(), getSettings()]);
  // The live scenario uses the settings as they are now (edits made on the normal pages included).
  const packs = sc.items.map((s) => ({ id: s.id, name: s.name, active: s.id === sc.active, pack: s.id === sc.active ? live : s.pack }));
  if (!packs.some((p) => p.active)) packs.unshift({ id: "live", name: "Live now", active: true, pack: live });
  const all = idx.all.filter((p) => p.status === "active" && p.price > 0);
  return { packs, byId: new Map(all.map((p) => [p.id, p])), all, pm, settings };
}

/** One basket under one scenario. */
export function simulate(ctx: Ctx, P: Pack, items: { productId: string; qty: number }[], c: Customer, courierCost: number, assumeMarginPct = 30, scenarioName = ""): SimResult {
  const now = Date.now();
  const auto = storeDiscounts(P.promotions).filter((d) => !d.code && d.minSubtotal === 0 && isLive(d, now));
  const margins = { ...P.margins } as unknown as Margins;
  const pmOn = P.growth.priceMatch.enabled;
  const lines: (SimLine & { ql: QuoteLine; onSale: boolean; sp: boolean; floor?: number })[] = [];
  for (const it of items) {
    const p = ctx.byId.get(it.productId);
    if (!p || it.qty < 1) continue;
    const costKnown = typeof p.cost === "number" && p.cost > 0;
    const cost = costKnown ? p.cost! : r2(p.price * (1 - assumeMarginPct / 100));
    // Shelf price: automatic sale, stopped at the minimum margin, then SuperPrice.
    let price = p.price, why = "Regular price", onSale = false, sp = false;
    let s = auto.length ? salePrice(p, auto, now) : null;
    const floor = floorPrice(p, margins);
    if (s?.rule && floor !== undefined && s.price < floor) s = floor < p.price - 0.005 ? { ...s, price: floor } : null;
    if (s?.rule) { price = s.price; why = s.rule.name || "Sale"; onSale = true; }
    const m = pmOn ? ctx.pm.map.get(p.id) : undefined;
    if (m) { const mp = Math.max(m.p, floor ?? 0); if (mp < price - 0.005) { price = mp; why = "SuperPrice"; sp = true; } }
    const ql: QuoteLine = { ...(p as unknown as QuoteLine), productId: p.id, name: p.name, price, basePrice: p.price, qty: it.qty, superPrice: sp, floor };
    lines.push({ productId: p.id, name: p.name, brand: p.brand, qty: it.qty, regular: p.price, shelf: price, paid: price, cost, costKnown, why, marginPct: 0, ql, onSale, sp, floor });
  }
  const settings: Settings = { ...ctx.settings, delivery: { ...ctx.settings.delivery, ...P.delivery } };
  const regularTotal = r2(lines.reduce((x, l) => x + l.regular * l.qty, 0));
  const subtotal = r2(lines.reduce((x, l) => x + l.shelf * l.qty, 0));
  const discounts: { name: string; amount: number }[] = [];
  const wp = P.growth.waPrice;
  let freeDeliveryFrom = Infinity;

  if (c.waFirst && wp?.enabled) {
    // WhatsApp price: each product down to cost + the campaign margin (never above the shelf price); nothing else stacks.
    let amt = 0;
    for (const l of lines) { const t = waTarget(l.cost, wp.marginPct); if (t !== undefined && t < l.shelf) { amt += (l.shelf - t) * l.qty; l.paid = t; l.why = "WhatsApp price"; } }
    if (amt > 0) discounts.push({ name: `WhatsApp price (${wp.marginPct}% margin)`, amount: r2(amt) });
  } else {
    // Cart rules with a minimum spend, and a typed code.
    const q = quote(lines.map((l) => l.ql), P.promotions, settings, { code: c.code || undefined, zone: c.zone, now });
    for (const d of q.discounts) discounts.push({ name: d.name, amount: d.amount });
    // One customer offer: the best of welcome code, app first order, Club price and Subscribe & save.
    const plain = lines.filter((l) => !l.onSale && !l.sp);
    const plainTotal = plain.reduce((x, l) => x + l.shelf * l.qty, 0);
    const offers: { name: string; amount: number }[] = [];
    if (c.welcome && P.growth.popup.percent > 0) offers.push({ name: `Welcome code ${P.growth.popup.percent}%`, amount: (plainTotal * P.growth.popup.percent) / 100 });
    if (c.appFirst && P.growth.apps.firstPct > 0) offers.push({ name: `First app order ${P.growth.apps.firstPct}%`, amount: (plainTotal * P.growth.apps.firstPct) / 100 });
    const mp = P.growth.club.memberPrice;
    if (c.club && mp?.enabled && mp.percent > 0) offers.push({ name: `Club member price ${mp.percent}%`, amount: (plainTotal * mp.percent) / 100 });
    const sub = P.growth.subscribe;
    if (sub.enabled && c.subscribe === "unlocked") offers.push({ name: `Subscribe & save ${sub.monthly}%`, amount: (subtotal * sub.monthly) / 100 });
    if (sub.enabled && c.subscribe === "first" && sub.promo?.enabled && sub.promo.firstPct) offers.push({ name: `Subscription first order ${sub.promo.firstPct}%`, amount: (subtotal * sub.promo.firstPct) / 100 });
    const best = offers.sort((a, b) => b.amount - a.amount)[0];
    if (best && best.amount > 0) discounts.push({ ...best, amount: r2(best.amount) });
    if (sub.enabled && c.subscribe === "first" && sub.promo?.enabled && sub.promo.freeDelivery) freeDeliveryFrom = 0;
    // Bulk buy: 2+ of the same item, never below cost + the SuperPrice margin.
    const bulk = P.growth.bulk;
    const pct0 = bulk.pct > 0 ? bulk.pct : P.growth.subscribe.quarterly;
    if (bulk.enabled && pct0 > 0 && c.subscribe === "none") {
      let amt = 0;
      for (const l of lines) {
        if (l.qty < 2 || l.sp) continue;
        const units = Math.min(l.qty, bulk.maxUnits || l.qty);
        const fl = Math.max(l.cost * (1 + P.growth.priceMatch.marginPct / 100), l.floor ?? 0);
        const pct = Math.max(0, Math.min(pct0, (1 - fl / l.shelf) * 100));
        amt += (l.shelf * units * pct) / 100;
      }
      if (amt > 0) discounts.push({ name: `Bulk buy up to ${pct0}%`, amount: r2(amt) });
    }
  }
  // Discounts never take the basket below zero.
  let discountTotal = r2(Math.min(subtotal, discounts.reduce((x, d) => x + d.amount, 0)));
  const after = r2(subtotal - discountTotal);
  // Delivery: the scenario's fee and free threshold, free for SuperPrime members from their minimum.
  let delivery = deliveryFor(settings, after, c.zone);
  const pr = P.growth.prime;
  if (pr.enabled && c.prime !== "none" && after >= pr.freeMin) delivery = 0;
  if (after >= freeDeliveryFrom) delivery = 0;
  const primeFee = pr.enabled ? (c.prime === "join" ? pr.monthlyPrice : c.prime === "year" ? pr.yearlyPrice : 0) : 0;
  // Spread order-level discounts over the lines to show what each line was really paid.
  const linesPaid = lines.reduce((x, l) => x + l.paid * l.qty, 0);
  const waDisc = discounts.filter((d) => d.name.startsWith("WhatsApp price")).reduce((x, d) => x + d.amount, 0);
  const orderDisc = Math.max(0, discountTotal - waDisc);
  for (const l of lines) {
    const share = linesPaid > 0 ? (l.paid * l.qty) / linesPaid : 0;
    l.paid = r2(l.paid - (orderDisc * share) / l.qty);
    l.marginPct = l.paid > 0 ? Math.round(((l.paid - l.cost) / l.paid) * 1000) / 10 : -100;
  }
  discountTotal = r2(discountTotal);
  const goodsCost = r2(lines.reduce((x, l) => x + l.cost * l.qty, 0));
  const paid = r2(after + delivery + primeFee);
  const profit = r2(paid - goodsCost - courierCost);
  return {
    scenario: scenarioName, lines: lines.map(({ ql: _q, onSale: _o, sp: _s, floor: _f, ...l }) => l), regularTotal, subtotal, discounts, discountTotal,
    delivery, primeFee, paid, goodsCost, courier: courierCost, profit, marginPct: paid > 0 ? Math.round((profit / paid) * 1000) / 10 : 0, freeDelivery: delivery === 0,
  };
}

// ── Many simulated orders ──

export type BatchParams = {
  orders: number; seed: number; itemsMin: number; itemsMax: number; qtyMax: number; priceMin: number; priceMax: number; brand: string; category: string;
  shares: { primeMember: number; primeJoin: number; waFirst: number; welcome: number; club: number; appFirst: number; subFirst: number; subUnlocked: number; code: number };
  code: string; courierCost: number; refusedPct: number; assumeMarginPct: number;
};

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The same random orders for every scenario, so the comparison is fair. */
export function makeOrders(ctx: Ctx, b: BatchParams) {
  const rnd = rng(b.seed || 1);
  const pool = ctx.all.filter((p) => p.inStock !== false && p.price >= b.priceMin && p.price <= (b.priceMax || Infinity) && (!b.brand || p.brand.toLowerCase() === b.brand.toLowerCase()) && (!b.category || p.category === b.category));
  if (!pool.length) return [];
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
  const yes = (pct: number) => rnd() * 100 < pct;
  return Array.from({ length: Math.min(2000, Math.max(1, b.orders)) }, () => {
    const n = b.itemsMin + Math.floor(rnd() * (Math.max(b.itemsMax, b.itemsMin) - b.itemsMin + 1));
    const items = Array.from({ length: n }, () => ({ productId: pick(pool).id, qty: 1 + Math.floor(rnd() * Math.max(1, b.qtyMax)) }));
    const s = b.shares;
    const primeRoll = rnd() * 100;
    const subRoll = rnd() * 100;
    const c: Customer = {
      prime: primeRoll < s.primeMember ? "member" : primeRoll < s.primeMember + s.primeJoin ? "join" : "none",
      waFirst: yes(s.waFirst), welcome: yes(s.welcome), club: yes(s.club), appFirst: yes(s.appFirst),
      subscribe: subRoll < s.subFirst ? "first" : subRoll < s.subFirst + s.subUnlocked ? "unlocked" : "none",
      code: b.code && yes(s.code) ? b.code : "",
    };
    return { items, c, refused: yes(b.refusedPct) };
  });
}

export function runBatch(ctx: Ctx, P: Pack, orders: ReturnType<typeof makeOrders>, b: BatchParams, name: string) {
  const t = { orders: 0, refused: 0, regular: 0, discounts: 0, delivery: 0, primeFees: 0, paid: 0, goodsCost: 0, courier: 0, profit: 0, freeDelivery: 0, lossOrders: 0 };
  const byDiscount = new Map<string, number>();
  for (const o of orders) {
    const r = simulate(ctx, P, o.items, o.c, b.courierCost, b.assumeMarginPct, name);
    t.orders++;
    if (o.refused) { t.refused++; t.courier += b.courierCost; t.profit -= b.courierCost; continue; } // courier paid, nothing sold
    t.regular += r.regularTotal; t.discounts += r.regularTotal - r.subtotal + r.discountTotal; t.delivery += r.delivery; t.primeFees += r.primeFee;
    t.paid += r.paid; t.goodsCost += r.goodsCost; t.courier += r.courier; t.profit += r.profit;
    if (r.freeDelivery) t.freeDelivery++;
    if (r.profit < 0) t.lossOrders++;
    if (r.regularTotal - r.subtotal > 0.005) byDiscount.set("Shelf price cuts (sales, SuperPrice)", (byDiscount.get("Shelf price cuts (sales, SuperPrice)") ?? 0) + r.regularTotal - r.subtotal);
    for (const d of r.discounts) { const k = d.name.replace(/\s*(up to\s*)?\d+(\.\d+)?%.*$/, "").replace(/\s*\(.*$/, "").trim() || d.name; byDiscount.set(k, (byDiscount.get(k) ?? 0) + d.amount); }
  }
  const sold = Math.max(1, t.orders - t.refused);
  return {
    scenario: name, ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, r2(v)])),
    avgBasket: r2(t.paid / sold), avgProfit: r2(t.profit / Math.max(1, t.orders)), marginPct: t.paid > 0 ? Math.round((t.profit / t.paid) * 1000) / 10 : 0,
    discountPct: t.regular > 0 ? Math.round((t.discounts / t.regular) * 1000) / 10 : 0, freeDeliveryPct: Math.round((t.freeDelivery / sold) * 1000) / 10,
    byDiscount: [...byDiscount].map(([name, amount]) => ({ name, amount: r2(amount) })).sort((a, b) => b.amount - a.amount),
  };
}
