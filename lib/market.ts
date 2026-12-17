import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { getIndex } from "@/lib/catalog";
import type { ProductLite } from "@/lib/data/catalog";

// Marketplace: several sellers (pharmacies, beauty stores, brands) offer the same product.
// SuperYou itself is seller "superyou": its offer is the product's own price and stock.
//
// Database (inside the marketplace copy's own key space):
//   mkt:sellers   hash  sellerId → Seller
//   mkt:offers    hash  productId → Offer[] (other sellers only)
//   mkt:sub       hash  subOrderId → SubOrder (one per seller per customer order)
//   mkt:sub:all   zset  subOrderId by time;  mkt:sub:s:<sellerId> zset by time
//   mkt:apps      hash  applicationId → Application;  mkt:doc:<appId>:<n> one uploaded document (data URL)
//   mkt:payouts   hash  payoutId → Payout
//   mkt:cfg       commission grid and fees

export const SELF = "superyou";
export const VSEP = "~"; // cart id of a seller's offer: <productId>~<sellerId>

export type Seller = {
  id: string; slug: string; name: string; kind: "pharmacy" | "beauty" | "brand" | "sports";
  city: string; area: string; about: string; phone: string; email: string; pickup: string;
  rating: number; ratings: number; joined: string; status: "active" | "paused";
  prepHours: number; demo?: boolean; commission?: Record<string, number>;
};
export type Offer = { sellerId: string; price: number; stock: number; expiry?: string; updatedAt: string };
export type Application = {
  id: string; at: string; status: "new" | "approved" | "declined";
  business: string; legalName: string; kind: Seller["kind"]; licence: string; vat: string;
  contact: string; phone: string; email: string; city: string; address: string; categories: string[];
  catalogueSize: string; message: string; docs: { name: string; type: string; size: number }[]; sellerId?: string;
};
export type SubLine = { productId: string; name: string; brand: string; qty: number; unitPrice: number; lineTotal: number; category: string; ratePct: number; commission: number };
export type SubOrder = {
  id: string; orderId: string; sellerId: string; createdAt: string; test?: boolean;
  status: "new" | "ready" | "picked" | "delivered" | "cancelled" | "returned";
  lines: SubLine[]; gross: number; commission: number; fee: number; net: number;
  customerArea: string; readyAt?: string; pickedAt?: string; deliveredAt?: string; payableAt?: string; payoutId?: string;
};
export type Payout = { id: string; sellerId: string; at: string; amount: number; subIds: string[]; ref: string; by: string };
export type MarketCfg = { rates: Record<string, number>; defaultRate: number; orderFee: number; holdDays: number; pilotRate: number; pilotUntil: string };

export const DEFAULT_CFG: MarketCfg = {
  // Commission on the item price (before delivery), by category; pilot sellers pay pilotRate until pilotUntil.
  rates: { skincare: 15, suncare: 15, makeup: 15, hair: 15, body: 15, nails: 15, men: 15, "oral-care": 12, fragrance: 12, supplements: 12, health: 12, baby: 12, sports: 12 },
  defaultRate: 15,
  orderFee: 1.5, // per seller sub-order (pick-up and packaging)
  holdDays: 7, // paid out this many days after delivery (returns window)
  pilotRate: 10,
  pilotUntil: "",
};

const j = <T>(s: unknown): T | null => { try { return typeof s === "string" ? (JSON.parse(s) as T) : null; } catch { return null; } };
const r2 = (n: number) => Math.round(n * 100) / 100;

// ── Settings ──
export async function getCfg(): Promise<MarketCfg> {
  const c = j<Partial<MarketCfg>>(await db.cmd<string | null>(["GET", "mkt:cfg"]));
  return { ...DEFAULT_CFG, ...(c ?? {}), rates: { ...DEFAULT_CFG.rates, ...(c?.rates ?? {}) } };
}
export async function saveCfg(c: MarketCfg) { await db.cmd(["SET", "mkt:cfg", JSON.stringify(c)]); }

export function rateFor(cfg: MarketCfg, seller: Seller | undefined, category: string) {
  if (seller?.commission?.[category] !== undefined) return seller.commission[category];
  if (cfg.pilotUntil && Date.now() < Date.parse(cfg.pilotUntil) && cfg.pilotRate > 0) return cfg.pilotRate;
  return cfg.rates[category] ?? cfg.defaultRate;
}

// ── Sellers ──
export const SELF_SELLER: Seller = {
  id: SELF, slug: "superyou", name: "SuperYou", kind: "pharmacy", city: "Metn", area: "Zalka", about: "Sold and shipped by SuperYou.",
  phone: "", email: "", pickup: "", rating: 4.9, ratings: 0, joined: "2026-01-01", status: "active", prepHours: 0,
};

const gs = globalThis as unknown as { __mkSellers?: { at: number; map: Map<string, Seller> } };
export async function sellers(): Promise<Map<string, Seller>> {
  if (gs.__mkSellers && Date.now() - gs.__mkSellers.at < 10_000) return gs.__mkSellers.map;
  const raw = await db.cmd<string[]>(["HGETALL", "mkt:sellers"]).catch(() => [] as string[]);
  const map = new Map<string, Seller>();
  for (let i = 0; i < (raw?.length ?? 0); i += 2) { const s = j<Seller>(raw[i + 1]); if (s) map.set(s.id, s); }
  gs.__mkSellers = { at: Date.now(), map };
  return map;
}
export async function getSeller(id: string) { return id === SELF ? SELF_SELLER : (await sellers()).get(id) ?? null; }
export async function sellerBySlug(slug: string) { return slug === SELF ? SELF_SELLER : [...(await sellers()).values()].find((s) => s.slug === slug) ?? null; }
export async function saveSeller(s: Seller) { await db.cmd(["HSET", "mkt:sellers", s.id, JSON.stringify(s)]); gs.__mkSellers = undefined; }

export const slugifySeller = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "seller";

// ── Offers ──
const go = globalThis as unknown as { __mkOffers?: { at: number; map: Map<string, Offer[]> } };
/** Every offer from other sellers (cached a few seconds per server instance). */
export async function allOffers(): Promise<Map<string, Offer[]>> {
  if (go.__mkOffers && Date.now() - go.__mkOffers.at < 8_000) return go.__mkOffers.map;
  const map = new Map<string, Offer[]>();
  let cursor = "0";
  do {
    const [next, flat] = await db.cmd<[string, string[]]>(["HSCAN", "mkt:offers", cursor, "COUNT", 1000]);
    for (let i = 0; i < flat.length; i += 2) { const o = j<Offer[]>(flat[i + 1]); if (o?.length) map.set(flat[i], o); }
    cursor = next;
  } while (cursor !== "0");
  go.__mkOffers = { at: Date.now(), map };
  return map;
}
export async function offersOf(productId: string): Promise<Offer[]> {
  return j<Offer[]>(await db.cmd<string | null>(["HGET", "mkt:offers", productId])) ?? [];
}
export async function setOffer(productId: string, o: Offer | { sellerId: string; remove: true }) {
  const list = (await offersOf(productId)).filter((x) => x.sellerId !== o.sellerId);
  if (!("remove" in o)) list.push(o);
  if (list.length) await db.cmd(["HSET", "mkt:offers", productId, JSON.stringify(list)]);
  else await db.cmd(["HDEL", "mkt:offers", productId]);
  go.__mkOffers = undefined;
}

export type ShownOffer = { sellerId: string; seller: Seller; price: number; stock: number; inStock: boolean; expiry?: string; cartId: string; best?: boolean };

/** All offers on one product, SuperYou's included, best first (in stock, lowest price, then rating). */
export async function offersFor(p: ProductLite): Promise<ShownOffer[]> {
  const [list, map] = await Promise.all([offersOf(p.id), sellers()]);
  const out: ShownOffer[] = [{ sellerId: SELF, seller: SELF_SELLER, price: p.price, stock: p.stock ?? (p.inStock ? 99 : 0), inStock: p.inStock && p.status === "active", cartId: p.id }];
  for (const o of list) {
    const s = map.get(o.sellerId);
    if (!s || s.status !== "active") continue;
    out.push({ sellerId: o.sellerId, seller: s, price: o.price, stock: o.stock, inStock: o.stock > 0, expiry: o.expiry, cartId: `${p.id}${VSEP}${o.sellerId}` });
  }
  out.sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price || b.seller.rating - a.seller.rating);
  if (out[0]?.inStock) out[0].best = true;
  return out;
}

/** A cart id → the product and the seller's offer (null offer = SuperYou's own). */
export function splitCartId(id: string) {
  const i = id.indexOf(VSEP);
  return i < 0 ? { productId: id, sellerId: SELF } : { productId: id.slice(0, i), sellerId: id.slice(i + 1) };
}

/** Prices a cart id: SuperYou's lines keep the catalogue; a seller's line takes the offer price and stock. */
export async function resolveOffer(cartId: string): Promise<{ productId: string; sellerId: string; price: number; stock: number; seller: Seller } | null> {
  const { productId, sellerId } = splitCartId(cartId);
  if (sellerId === SELF) return null;
  const [o, s] = await Promise.all([offersOf(productId), getSeller(sellerId)]);
  const offer = o.find((x) => x.sellerId === sellerId);
  if (!offer || !s || s.status !== "active") return { productId, sellerId, price: 0, stock: 0, seller: s ?? SELF_SELLER };
  return { productId, sellerId, price: offer.price, stock: offer.stock, seller: s };
}

/** Take sold units off a seller's offer (or put them back with a negative qty). */
export async function takeOfferStock(cartId: string, qty: number) {
  const { productId, sellerId } = splitCartId(cartId);
  if (sellerId === SELF) return;
  const list = await offersOf(productId);
  const o = list.find((x) => x.sellerId === sellerId);
  if (!o) return;
  o.stock = Math.max(0, o.stock - qty);
  o.updatedAt = new Date().toISOString();
  await db.cmd(["HSET", "mkt:offers", productId, JSON.stringify(list)]);
  go.__mkOffers = undefined;
}

// ── Sub-orders: one customer order split by seller ──
type OrderLike = { id: string; createdAt: string; test?: boolean; customer: { zone: string; city: string }; lines: { productId: string; name: string; brand: string; qty: number; unitPrice: number; lineTotal: number; gift?: boolean }[] };

export async function splitOrder(order: OrderLike): Promise<SubOrder[]> {
  const [cfg, map, idx] = await Promise.all([getCfg(), sellers(), getIndex()]);
  const bySeller = new Map<string, SubLine[]>();
  for (const l of order.lines) {
    if (l.gift || l.unitPrice <= 0) continue;
    const { productId, sellerId } = splitCartId(l.productId);
    if (sellerId === SELF) continue; // SuperYou's own lines follow the normal fulfilment
    const seller = map.get(sellerId);
    const category = idx.byId.get(productId)?.category ?? "";
    const ratePct = rateFor(cfg, seller, category);
    const arr = bySeller.get(sellerId) ?? [];
    arr.push({ productId, name: l.name, brand: l.brand, qty: l.qty, unitPrice: l.unitPrice, lineTotal: l.lineTotal, category, ratePct, commission: r2((l.lineTotal * ratePct) / 100) });
    bySeller.set(sellerId, arr);
  }
  const subs: SubOrder[] = [];
  let n = 0;
  for (const [sellerId, lines] of bySeller) {
    n++;
    const gross = r2(lines.reduce((a, l) => a + l.lineTotal, 0));
    const commission = r2(lines.reduce((a, l) => a + l.commission, 0));
    const fee = cfg.orderFee;
    const sub: SubOrder = {
      id: `${order.id}-${n}`, orderId: order.id, sellerId, createdAt: order.createdAt, ...(order.test ? { test: true } : {}),
      status: "new", lines, gross, commission, fee, net: r2(gross - commission - fee), customerArea: order.customer.city || order.customer.zone,
    };
    subs.push(sub);
    const t = Date.parse(order.createdAt) || Date.now();
    await db.pipeline([
      ["HSET", "mkt:sub", sub.id, JSON.stringify(sub)],
      ["ZADD", "mkt:sub:all", t, sub.id],
      ["ZADD", `mkt:sub:s:${sellerId}`, t, sub.id],
      ["SADD", `mkt:sub:o:${order.id}`, sub.id],
    ]);
  }
  return subs;
}

export async function getSub(id: string) { return j<SubOrder>(await db.cmd<string | null>(["HGET", "mkt:sub", id])); }
export async function saveSub(s: SubOrder) { await db.cmd(["HSET", "mkt:sub", s.id, JSON.stringify(s)]); }
export async function subsOfOrder(orderId: string): Promise<SubOrder[]> {
  const ids = await db.cmd<string[]>(["SMEMBERS", `mkt:sub:o:${orderId}`]).catch(() => [] as string[]);
  return subsByIds(ids ?? []);
}
async function subsByIds(ids: string[]): Promise<SubOrder[]> {
  if (!ids.length) return [];
  const vals = await db.cmd<(string | null)[]>(["HMGET", "mkt:sub", ...ids]);
  return vals.map((v) => j<SubOrder>(v)).filter((x): x is SubOrder => !!x);
}
export async function listSubs(sellerId?: string, limit = 200): Promise<SubOrder[]> {
  const ids = await db.cmd<string[]>(["ZREVRANGE", sellerId ? `mkt:sub:s:${sellerId}` : "mkt:sub:all", 0, limit - 1]);
  return subsByIds(ids ?? []);
}

/** Follows the customer order: delivered starts the hold period; cancelled or returned puts the offer stock back. */
export async function onOrderStatus(orderId: string, status: string) {
  const subs = await subsOfOrder(orderId);
  const cfg = await getCfg();
  const now = new Date().toISOString();
  for (const s of subs) {
    if (status === "delivered" && s.status !== "delivered") {
      s.status = "delivered"; s.deliveredAt = now; s.payableAt = new Date(Date.now() + cfg.holdDays * 864e5).toISOString();
    } else if ((status === "cancelled" || status === "returned" || status === "payment_failed") && !["cancelled", "returned"].includes(s.status)) {
      if (s.status !== "delivered" || status === "returned") for (const l of s.lines) await takeOfferStock(`${l.productId}${VSEP}${s.sellerId}`, -l.qty);
      s.status = status === "returned" ? "returned" : "cancelled";
    } else continue;
    await saveSub(s);
  }
}

/** What each seller is owed: delivered sub-orders past the hold period and not yet paid. */
export async function balances() {
  const all = await listSubs(undefined, 2000);
  const now = Date.now();
  const out = new Map<string, { due: number; pending: number; dueIds: string[]; paid: number }>();
  for (const s of all) {
    if (s.test) continue;
    const b = out.get(s.sellerId) ?? { due: 0, pending: 0, dueIds: [], paid: 0 };
    if (s.status === "delivered" && !s.payoutId) {
      if (s.payableAt && Date.parse(s.payableAt) <= now) { b.due = r2(b.due + s.net); b.dueIds.push(s.id); } else b.pending = r2(b.pending + s.net);
    } else if (s.payoutId) b.paid = r2(b.paid + s.net);
    out.set(s.sellerId, b);
  }
  return out;
}

export async function recordPayout(sellerId: string, subIds: string[], ref: string, by: string): Promise<Payout> {
  const subs = (await subsByIds(subIds)).filter((s) => s.sellerId === sellerId && s.status === "delivered" && !s.payoutId);
  const p: Payout = { id: `PO-${Date.now().toString(36).toUpperCase()}`, sellerId, at: new Date().toISOString(), amount: r2(subs.reduce((a, s) => a + s.net, 0)), subIds: subs.map((s) => s.id), ref, by };
  for (const s of subs) { s.payoutId = p.id; await saveSub(s); }
  await db.cmd(["HSET", "mkt:payouts", p.id, JSON.stringify(p)]);
  return p;
}
export async function payouts(sellerId?: string): Promise<Payout[]> {
  const raw = await db.cmd<string[]>(["HVALS", "mkt:payouts"]).catch(() => [] as string[]);
  return (raw ?? []).map((v) => j<Payout>(v)).filter((p): p is Payout => !!p && (!sellerId || p.sellerId === sellerId)).sort((a, b) => b.at.localeCompare(a.at));
}

// ── Applications ──
export async function saveApplication(a: Application) { await db.cmd(["HSET", "mkt:apps", a.id, JSON.stringify(a)]); }
export async function applications(): Promise<Application[]> {
  const raw = await db.cmd<string[]>(["HVALS", "mkt:apps"]).catch(() => [] as string[]);
  return (raw ?? []).map((v) => j<Application>(v)).filter((x): x is Application => !!x).sort((a, b) => b.at.localeCompare(a.at));
}
export async function getApplication(id: string) { return j<Application>(await db.cmd<string | null>(["HGET", "mkt:apps", id])); }
export const newId = (p: string) => `${p}${Date.now().toString(36)}${randomBytes(3).toString("hex")}`.toUpperCase();

// ── Seller sign-in: a link from the admin (HMAC, 30 days) sets a cookie ──
export const SELLER_COOKIE = "sy_seller";
const secret = () => process.env.MARKET_SECRET || process.env.ADMIN_SECRET || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || process.env.ADMIN_PASSWORD || "superyou-market-dev";
const sign = (s: string) => createHmac("sha256", secret()).update(`mkt:${s}`).digest("base64url").slice(0, 32);
export function sellerToken(sellerId: string, days = 30) {
  const exp = Math.floor(Date.now() / 1000) + days * 86400;
  return `${sellerId}.${exp}.${sign(`${sellerId}.${exp}`)}`;
}
export function readSellerToken(t: string | undefined | null): string | null {
  if (!t) return null;
  const [id, exp, sig] = t.split(".");
  if (!id || !exp || !sig || Number(exp) * 1000 < Date.now()) return null;
  const want = Buffer.from(sign(`${id}.${exp}`)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}
/** Label link for one sub-order (printable, no sign-in). */
export const subToken = (subId: string) => sign(`sub:${subId}`).slice(0, 20);
export const subTokenOk = (subId: string, t: string) => { const a = Buffer.from(subToken(subId)), b = Buffer.from(t || ""); return a.length === b.length && timingSafeEqual(a, b); };

/** Product page: every seller's offer for each variant (only when another seller has an offer). */
export async function marketFor(variants: ProductLite[]): Promise<Record<string, import("@/components/market/SellerPanel").MarketOffer[]> | undefined> {
  const out: Record<string, import("@/components/market/SellerPanel").MarketOffer[]> = {};
  let any = false;
  for (const v of variants) {
    const list = await offersFor(v);
    if (list.length > 1) any = true;
    out[v.id] = list.map((o) => ({ sellerId: o.sellerId, sellerName: o.seller.name, sellerSlug: o.seller.slug, self: o.sellerId === SELF, rating: o.seller.rating, ratings: o.seller.ratings, area: o.seller.area, price: o.price, stock: o.stock, inStock: o.inStock, cartId: o.cartId, best: o.best, expiry: o.expiry, prepHours: o.seller.prepHours }));
  }
  return any ? out : undefined;
}
