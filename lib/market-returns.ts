import "server-only";
import { db } from "@/lib/db";
import { getOrder, refundOrder, type Order } from "@/lib/orders";
import { addAdjustment, getCfg, getSeller, newId, rateFor, sellers, SELF, splitCartId, takeOfferStock } from "@/lib/market";
import { LEGAL_RETURN_DAYS, ruleFor, termsFor } from "@/lib/market-promise";

// Returns and SuperYou Guarantee claims (marketplace copy). One returns desk for every seller:
// the customer asks on the order page, SuperYou collects, checks and refunds, then settles with the seller.
//   mkt:ret        hash  returnId → ReturnReq
//   mkt:ret:all    zset  returnId by time
//   mkt:ret:o:<id> set   returnIds of one order
//   mkt:retph:<id> one photo (data URL)

export const RETURN_DAYS = LEGAL_RETURN_DAYS; // Law 659/2005, art. 55: 10 days to change one's mind on a distance purchase
export const GUARANTEE_DAYS = 30; // SuperYou Guarantee: problems reported within 30 days of delivery
const PROBLEM_FAST: Reason[] = ["damaged", "wrong"]; // must be reported within the 10-day window
export const REASONS = {
  changed_mind: { label: "Changed my mind (unopened, sealed)", fault: "customer" },
  damaged: { label: "Arrived damaged", fault: "superyou" },
  wrong: { label: "Wrong item sent", fault: "seller" },
  expired: { label: "Expired or close to expiry", fault: "seller" },
  faulty: { label: "Faulty or not as described", fault: "seller" },
  not_received: { label: "Not received", fault: "superyou" },
} as const;
export type Reason = keyof typeof REASONS;
export type Liable = "customer" | "seller" | "superyou";

export type ReturnItem = { productId: string; name: string; brand: string; qty: number; unitPrice: number; sellerId: string };
export type ReturnReq = {
  id: string; orderId: string; at: string; items: ReturnItem[]; reason: Reason; note: string; hasPhoto: boolean;
  refundVia: "whish" | "credit" | "cash";
  status: "requested" | "approved" | "collected" | "refunded" | "rejected";
  estimate: number; amount?: number; fee?: number; liable?: Liable; decision?: string;
  history: { at: string; status: ReturnReq["status"]; by: string; note?: string }[];
};

const j = <T>(s: unknown): T | null => { try { return typeof s === "string" ? (JSON.parse(s) as T) : null; } catch { return null; } };
const r2 = (n: number) => Math.round(n * 100) / 100;

/** When the order was delivered (from its history), if it was. */
export function deliveredAt(o: Order): number | null {
  const h = [...(o.history ?? [])].reverse().find((x) => x.status === "delivered");
  if (h) return Date.parse(h.at);
  return o.status === "delivered" ? Date.parse(o.fulfil?.deliveredAt ?? o.createdAt) : null;
}

/** What the customer can still return on this order, line by line (quantities already requested are taken off).
 *  Each line follows its product rule (layer 2) and the seller's terms at the time of the order (layer 3):
 *  changing your mind = the seller's return window (at least 10 days) unless the product can't be returned;
 *  a problem (faulty, expired, not as described) = the SuperYou Guarantee's 30 days, or the seller's warranty if longer. */
export async function returnable(o: Order) {
  const [prior, map, cfg, subs, idx] = await Promise.all([returnsOfOrder(o.id), sellers(), getCfg(), (await import("@/lib/market")).subsOfOrder(o.id), (await import("@/lib/catalog")).getIndex()]);
  const taken = new Map<string, number>();
  for (const r of prior) if (r.status !== "rejected") for (const i of r.items) taken.set(i.productId, (taken.get(i.productId) ?? 0) + i.qty);
  const del = deliveredAt(o);
  const since = del ? (Date.now() - del) / 864e5 : 0;
  const left = (days: number) => (del ? Math.max(0, Math.ceil(days - since)) : 0);
  const lines = o.lines.filter((l) => !l.gift && l.unitPrice > 0 && !["superprime"].includes(l.productId)).map((l) => {
    const { productId, sellerId } = splitCartId(l.productId);
    const sub = subs.find((x) => x.sellerId === sellerId)?.lines.find((x) => `${x.productId}${sellerId === SELF ? "" : "~" + sellerId}` === l.productId);
    const terms = termsFor(sub, undefined);
    const rule = ruleFor(cfg.productRules, idx.byId.get(productId)?.category ?? sub?.category ?? "");
    return {
      productId: l.productId, name: l.name, brand: l.brand, unitPrice: l.unitPrice, qty: l.qty - (taken.get(l.productId) ?? 0),
      seller: sellerId === SELF ? "SuperYou" : map.get(sellerId)?.name ?? "Seller", sellerId,
      rule: rule.returns, returnDays: terms.returnDays, warrantyMonths: rule.warranty ? terms.warrantyMonths : 0,
      changeDaysLeft: rule.returns === "none" ? 0 : left(terms.returnDays),
      problemDaysLeft: left(Math.max(GUARANTEE_DAYS, rule.warranty ? terms.warrantyMonths * 30 : 0)),
      fastDaysLeft: left(LEGAL_RETURN_DAYS), // damage or a wrong item: report within 10 days
    };
  }).filter((l) => l.qty > 0);
  return {
    delivered: !!del,
    daysLeft: del ? Math.max(0, ...lines.map((l) => Math.max(l.changeDaysLeft, l.problemDaysLeft))) : null,
    lines,
    requests: prior.map(publicReturn),
  };
}

export function publicReturn(r: ReturnReq) {
  return { id: r.id, at: r.at, status: r.status, reason: REASONS[r.reason].label, items: r.items.map((i) => ({ name: i.name, qty: i.qty })), estimate: r.estimate, amount: r.amount, decision: r.decision };
}

export async function createReturn(o: Order, input: { items: { productId: string; qty: number }[]; reason: Reason; note: string; refundVia: ReturnReq["refundVia"]; photo?: string }) {
  const info = await returnable(o);
  const cfg = await getCfg();
  if (input.reason === "not_received") {
    if (info.delivered) throw new Error("This order shows as delivered. Please choose another reason or contact us.");
    if (Date.now() - Date.parse(o.createdAt) < 5 * 864e5) throw new Error("Orders usually arrive within 5 days. If it hasn't come after that, report it here.");
  } else if (!info.delivered) throw new Error("You can ask for a return once the order is delivered.");
  const items: ReturnItem[] = [];
  for (const it of input.items) {
    const l = info.lines.find((x) => x.productId === it.productId);
    if (!l || it.qty < 1) continue;
    if (input.reason === "changed_mind") {
      if (l.rule === "none") throw new Error(`${l.name} can't be returned once delivered unless it's faulty, damaged, wrong or expired.`);
      if (l.changeDaysLeft <= 0) throw new Error(`The ${l.returnDays}-day return window for ${l.name} has closed.`);
    } else if (input.reason !== "not_received") {
      const daysLeft = PROBLEM_FAST.includes(input.reason) ? l.fastDaysLeft : l.problemDaysLeft;
      if (daysLeft <= 0) throw new Error(`It's too late to report this for ${l.name}. Contact us and we'll look at it with the seller.`);
    }
    items.push({ productId: l.productId, name: l.name, brand: l.brand, qty: Math.min(it.qty, l.qty), unitPrice: l.unitPrice, sellerId: l.sellerId });
  }
  if (!items.length) throw new Error("Choose at least one item.");
  const value = r2(items.reduce((a, i) => a + i.unitPrice * i.qty, 0));
  const fee = input.reason === "changed_mind" ? cfg.returnFee : 0;
  // Our fault or the seller's on the whole order: the delivery fee comes back too.
  const allBack = info.lines.every((l) => (items.find((i) => i.productId === l.productId)?.qty ?? 0) >= l.qty);
  const estimate = r2(Math.max(0, value - fee + (fee === 0 && allBack ? o.delivery : 0)));
  const id = newId("RET-");
  const now = new Date().toISOString();
  const r: ReturnReq = { id, orderId: o.id, at: now, items, reason: input.reason, note: input.note.slice(0, 600), hasPhoto: !!input.photo, refundVia: input.refundVia, status: "requested", estimate, fee, history: [{ at: now, status: "requested", by: "customer" }] };
  if (input.photo) await db.cmd(["SET", `mkt:retph:${id}`, input.photo, "EX", 60 * 86400]);
  await db.pipeline([["HSET", "mkt:ret", id, JSON.stringify(r)], ["ZADD", "mkt:ret:all", Date.now(), id], ["SADD", `mkt:ret:o:${o.id}`, id]]);
  return r;
}

export async function getReturn(id: string) { return j<ReturnReq>(await db.cmd<string | null>(["HGET", "mkt:ret", id])); }
async function saveReturn(r: ReturnReq) { await db.cmd(["HSET", "mkt:ret", r.id, JSON.stringify(r)]); }
export async function returnsOfOrder(orderId: string): Promise<ReturnReq[]> {
  const ids = await db.cmd<string[]>(["SMEMBERS", `mkt:ret:o:${orderId}`]).catch(() => [] as string[]);
  if (!ids?.length) return [];
  const vals = await db.cmd<(string | null)[]>(["HMGET", "mkt:ret", ...ids]);
  return vals.map((v) => j<ReturnReq>(v)).filter((x): x is ReturnReq => !!x).sort((a, b) => a.at.localeCompare(b.at));
}
export async function listReturns(limit = 200): Promise<ReturnReq[]> {
  const ids = await db.cmd<string[]>(["ZREVRANGE", "mkt:ret:all", 0, limit - 1]);
  if (!ids?.length) return [];
  const vals = await db.cmd<(string | null)[]>(["HMGET", "mkt:ret", ...ids]);
  return vals.map((v) => j<ReturnReq>(v)).filter((x): x is ReturnReq => !!x);
}
export async function returnPhoto(id: string) { return db.cmd<string | null>(["GET", `mkt:retph:${id}`]); }

/** Admin: approve (arrange pick-up), mark collected, reject, or refund (and settle with the seller). */
export async function decideReturn(id: string, d: { action: "approve" | "collected" | "reject" | "refund"; amount?: number; liable?: Liable; note?: string; restock?: boolean }, by: string) {
  const r = await getReturn(id);
  if (!r) throw new Error("Return not found");
  if (r.status === "refunded" || r.status === "rejected") throw new Error("This return is already closed.");
  const now = new Date().toISOString();
  if (d.action === "approve") r.status = "approved";
  else if (d.action === "collected") r.status = "collected";
  else if (d.action === "reject") { r.status = "rejected"; r.decision = d.note || "Not eligible for return"; }
  else {
    const liable: Liable = d.liable ?? (REASONS[r.reason].fault as Liable);
    const amount = r2(d.amount ?? r.estimate);
    if (amount > 0) await refundOrder(r.orderId, { amount, reason: `Return ${r.id}: ${REASONS[r.reason].label}`, method: r.refundVia === "credit" ? "giftcard" : r.refundVia === "whish" ? "whish" : "cash", restocked: r.reason === "changed_mind" && d.restock !== false ? r.items.filter((i) => i.sellerId === SELF).map((i) => ({ productId: i.productId, qty: i.qty })) : [], by });
    // Settle with each seller: change of mind = the seller gives back what they were paid for the item;
    // seller's fault = the full item price; damaged in delivery or not received = SuperYou pays, the seller keeps their payout.
    const cfg = await getCfg();
    for (const i of r.items) {
      if (i.sellerId === SELF) continue;
      const seller = await getSeller(i.sellerId);
      const o = await getOrder(r.orderId);
      const { productId } = splitCartId(i.productId);
      const category = o ? ((await (await import("@/lib/catalog")).getIndex()).byId.get(productId)?.category ?? "") : "";
      const line = i.unitPrice * i.qty;
      const back = liable === "seller" ? line : liable === "customer" ? line * (1 - rateFor(cfg, seller ?? undefined, category) / 100) : 0;
      if (back > 0) await addAdjustment({ sellerId: i.sellerId, amount: -back, reason: `Return ${r.id} (${REASONS[r.reason].label})`, returnId: r.id, orderId: r.orderId });
      // Unopened returns go back on the seller's shelf (their stock count).
      if (d.restock !== false && r.reason === "changed_mind") await takeOfferStock(i.productId, -i.qty);
    }
    r.status = "refunded"; r.amount = amount; r.liable = liable; r.decision = d.note;
  }
  r.history = [...r.history, { at: now, status: r.status, by, note: d.note }];
  await saveReturn(r);
  return r;
}
