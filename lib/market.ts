import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { getIndex } from "@/lib/catalog";
import type { ProductLite } from "@/lib/data/catalog";
import { termsFor, type OfferTerms, type ProductRule } from "@/lib/market-promise";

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
  rating: number; ratings: number; joined: string;
  /** draft = signed up, setting up · pending = sent for review · active = live · paused = hidden by SuperYou */
  status: "draft" | "pending" | "active" | "paused";
  prepHours: number; demo?: boolean; commission?: Record<string, number>;
  /** Layer 3 defaults for all this seller's offers (a longer return window, a warranty). */
  terms?: Partial<OfferTerms>;
  /** Filled in by the seller during set-up (Seller Central → Set up your account). */
  profile?: SellerProfile;
};
export type SellerProfile = {
  legalName?: string; licence?: string; vat?: string; contact?: string; address?: string;
  categories?: string[]; catalogueSize?: string;
  payout?: { method: "bank" | "whish"; bank?: string; holder?: string; account?: string; whish?: string };
  docs?: { name: string; type: string; size: number }[];
  submittedAt?: string;
  /** Seller Agreement accepted at sign-up (version and time). */
  agreement?: { version: string; at: string };
};
export type Offer = { sellerId: string; price: number; stock: number; expiry?: string; updatedAt: string; returnDays?: number; warrantyMonths?: number; /** When the current price was first set (a deal's "was" price must have been on sale for a while). */ priceSince?: string; /** Seller deal: the seller's own earlier price (must be a price they really charged) and the last day of the deal. */ wasPrice?: number; dealUntil?: string };
/** A seller deal that is on today: the earlier price is higher than today's and the end date has not passed. */
export const DEAL_MIN_DAYS = 7, DEAL_MAX_DAYS = 14;
export const liveDeal = (o: Pick<Offer, "price" | "wasPrice" | "dealUntil">, now = new Date()) => !!o.wasPrice && o.wasPrice > o.price && !!o.dealUntil && o.dealUntil >= now.toISOString().slice(0, 10);
export type Application = {
  id: string; at: string; status: "new" | "approved" | "declined";
  business: string; legalName: string; kind: Seller["kind"]; licence: string; vat: string;
  contact: string; phone: string; email: string; city: string; address: string; categories: string[];
  catalogueSize: string; message: string; docs: { name: string; type: string; size: number }[]; sellerId?: string;
  /** Where the documents are kept (mkt:doc:<docKey>:<n>): the application id, or the seller id for Seller Central sign-ups. */
  docKey?: string;
};
export type SubLine = { productId: string; name: string; brand: string; qty: number; unitPrice: number; lineTotal: number; category: string; ratePct: number; commission: number; /** Offer terms at the time of the order. */ returnDays?: number; warrantyMonths?: number };
export type SubOrder = {
  id: string; orderId: string; sellerId: string; createdAt: string; test?: boolean;
  status: "new" | "ready" | "picked" | "delivered" | "cancelled" | "returned";
  lines: SubLine[]; gross: number; commission: number; fee: number; net: number;
  customerArea: string; readyAt?: string; pickedAt?: string; deliveredAt?: string; payableAt?: string; payoutId?: string;
};
export type Payout = { id: string; sellerId: string; at: string; amount: number; subIds: string[]; ref: string; by: string };
export type MarketCfg = { rates: Record<string, number>; defaultRate: number; orderFee: number; holdDays: number; returnFee: number; pilotRate: number; pilotUntil: string; /** Layer 2: product rules by category (Admin → Marketplace → Product rules). */ productRules?: Record<string, ProductRule>; /** Home page banner (Admin → Marketplace → Overview). */ banner?: HomeBanner };
export type HomeBanner = { title: string; text?: string; href?: string; button?: string; until?: string };

export const DEFAULT_CFG: MarketCfg = {
  // Commission on the item price (before delivery), by category; pilot sellers pay pilotRate until pilotUntil.
  rates: { skincare: 15, suncare: 15, makeup: 15, hair: 15, body: 15, nails: 15, men: 15, "oral-care": 12, fragrance: 12, supplements: 12, health: 12, baby: 12, sports: 12 },
  defaultRate: 15,
  orderFee: 1.5, // per seller sub-order (pick-up and packaging)
  holdDays: 14, // paid out this many days after delivery: the 10-day return window plus time to collect and check a return
  returnFee: 3, // return pick-up fee deducted from change-of-mind refunds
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
  const all = await offersOf(productId);
  const prev = all.find((x) => x.sellerId === o.sellerId);
  const list = all.filter((x) => x.sellerId !== o.sellerId);
  if (!("remove" in o)) {
    // Track how long a price has been on sale; a new price ends any deal unless the deal set it.
    const same = prev && prev.price === o.price;
    const keepDeal = same && prev.dealUntil && !("dealUntil" in o) ? { wasPrice: prev.wasPrice, dealUntil: prev.dealUntil } : {};
    list.push({ ...o, ...keepDeal, priceSince: o.priceSince ?? (same ? prev.priceSince ?? prev.updatedAt : new Date().toISOString()) });
  }
  if (list.length) await db.cmd(["HSET", "mkt:offers", productId, JSON.stringify(list)]);
  else await db.cmd(["HDEL", "mkt:offers", productId]);
  go.__mkOffers = undefined;
}

export type ShownOffer = { sellerId: string; seller: Seller; price: number; stock: number; inStock: boolean; expiry?: string; cartId: string; best?: boolean; terms: OfferTerms; wasPrice?: number; dealUntil?: string };

/** All offers on one product, SuperYou's included, best first (in stock, lowest price, then rating). */
export async function offersFor(p: ProductLite): Promise<ShownOffer[]> {
  const [list, map] = await Promise.all([offersOf(p.id), sellers()]);
  const out: ShownOffer[] = [{ sellerId: SELF, seller: SELF_SELLER, price: p.price, stock: p.stock ?? (p.inStock ? 99 : 0), inStock: p.inStock && p.status === "active", cartId: p.id, terms: termsFor(undefined, undefined) }];
  for (const o of list) {
    const s = map.get(o.sellerId);
    if (!s || s.status !== "active") continue;
    out.push({ sellerId: o.sellerId, seller: s, price: o.price, stock: o.stock, inStock: o.stock > 0, expiry: o.expiry, cartId: `${p.id}${VSEP}${o.sellerId}`, terms: termsFor(o, s.terms), ...(liveDeal(o) ? { wasPrice: o.wasPrice, dealUntil: o.dealUntil } : {}) });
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
  const [cfg, map, idx, offers] = await Promise.all([getCfg(), sellers(), getIndex(), allOffers()]);
  const bySeller = new Map<string, SubLine[]>();
  for (const l of order.lines) {
    if (l.gift || l.unitPrice <= 0) continue;
    const { productId, sellerId } = splitCartId(l.productId);
    if (sellerId === SELF) continue; // SuperYou's own lines follow the normal fulfilment
    const seller = map.get(sellerId);
    const category = idx.byId.get(productId)?.category ?? "";
    const ratePct = rateFor(cfg, seller, category);
    const arr = bySeller.get(sellerId) ?? [];
    const t = termsFor(offers.get(productId)?.find((o) => o.sellerId === sellerId), seller?.terms);
    arr.push({ productId, name: l.name, brand: l.brand, qty: l.qty, unitPrice: l.unitPrice, lineTotal: l.lineTotal, category, ratePct, commission: r2((l.lineTotal * ratePct) / 100), returnDays: t.returnDays, warrantyMonths: t.warrantyMonths });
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
// ── Adjustments: money taken back from (or added to) a seller's next payout, e.g. a refunded return ──
export type Adjustment = { id: string; sellerId: string; at: string; amount: number; reason: string; returnId?: string; orderId?: string; payoutId?: string };
export async function addAdjustment(a: Omit<Adjustment, "id" | "at">) {
  const x: Adjustment = { ...a, amount: r2(a.amount), id: newId("ADJ-"), at: new Date().toISOString() };
  await db.cmd(["HSET", "mkt:adj", x.id, JSON.stringify(x)]);
  return x;
}
export async function adjustments(sellerId?: string): Promise<Adjustment[]> {
  const raw = await db.cmd<string[]>(["HVALS", "mkt:adj"]).catch(() => [] as string[]);
  return (raw ?? []).map((v) => j<Adjustment>(v)).filter((x): x is Adjustment => !!x && (!sellerId || x.sellerId === sellerId)).sort((a, b) => b.at.localeCompare(a.at));
}

export async function balances() {
  const [all, adj] = await Promise.all([listSubs(undefined, 2000), adjustments()]);
  const now = Date.now();
  const out = new Map<string, { due: number; pending: number; dueIds: string[]; paid: number; adjIds?: string[] }>();
  for (const a of adj) {
    if (a.payoutId) continue;
    const b = out.get(a.sellerId) ?? { due: 0, pending: 0, dueIds: [], paid: 0 };
    b.due = r2(b.due + a.amount); b.adjIds = [...(b.adjIds ?? []), a.id];
    out.set(a.sellerId, b);
  }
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

export async function recordPayout(sellerId: string, subIds: string[], ref: string, by: string, adjIds: string[] = []): Promise<Payout> {
  const subs = (await subsByIds(subIds)).filter((s) => s.sellerId === sellerId && s.status === "delivered" && !s.payoutId);
  const adj = (await adjustments(sellerId)).filter((a) => adjIds.includes(a.id) && !a.payoutId);
  const p: Payout = { id: `PO-${Date.now().toString(36).toUpperCase()}`, sellerId, at: new Date().toISOString(), amount: r2(subs.reduce((a, s) => a + s.net, 0) + adj.reduce((a, x) => a + x.amount, 0)), subIds: subs.map((s) => s.id), ref, by };
  for (const s of subs) { s.payoutId = p.id; await saveSub(s); }
  for (const a of adj) await db.cmd(["HSET", "mkt:adj", a.id, JSON.stringify({ ...a, payoutId: p.id })]);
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
    out[v.id] = list.map((o) => ({ sellerId: o.sellerId, sellerName: o.seller.name, sellerSlug: o.seller.slug, self: o.sellerId === SELF, rating: o.seller.rating, ratings: o.seller.ratings, area: o.seller.area, price: o.price, stock: o.stock, inStock: o.inStock, cartId: o.cartId, best: o.best, expiry: o.expiry, prepHours: o.seller.prepHours, returnDays: o.terms.returnDays, warrantyMonths: o.terms.warrantyMonths, wasPrice: o.wasPrice, dealUntil: o.dealUntil }));
  }
  return any ? out : undefined;
}


// ── Seller accounts (email + password), for sellers who sign up themselves ──
import { randomBytes as rb, scryptSync, timingSafeEqual as tse } from "node:crypto";
type Account = { sellerId: string; email: string; salt: string; hash: string; createdAt: string };
const normEmail = (e: string) => e.trim().toLowerCase();
const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 32).toString("hex");
export async function getAccount(email: string) { return j<Account>(await db.cmd<string | null>(["HGET", "mkt:acct", normEmail(email)])); }
export async function createAccount(email: string, password: string, sellerId: string) {
  const salt = rb(16).toString("hex");
  const a: Account = { sellerId, email: normEmail(email), salt, hash: hashPw(password, salt), createdAt: new Date().toISOString() };
  const ok = await db.cmd<number>(["HSETNX", "mkt:acct", a.email, JSON.stringify(a)]);
  return ok === 1;
}
export async function checkAccount(email: string, password: string): Promise<string | null> {
  const a = await getAccount(email);
  if (!a) return null;
  const want = Buffer.from(a.hash, "hex"), got = Buffer.from(hashPw(password, a.salt), "hex");
  return want.length === got.length && tse(want, got) ? a.sellerId : null;
}

/** Seller Central numbers for one seller: sales, orders, prices, payments and account health. */
export async function sellerStats(sellerId: string) {
  const [subs, offers, bal, cfg] = await Promise.all([listSubs(sellerId, 1000), allOffers(), balances(), getCfg()]);
  const seller = await getSeller(sellerId);
  const real = subs.filter((x) => !x.test);
  const counted = real.filter((x) => !["cancelled"].includes(x.status));
  const now = Date.now(), day = 864e5;
  const since = (d: number) => counted.filter((x) => now - Date.parse(x.createdAt) < d * day);
  const sum = (l: SubOrder[]) => r2(l.reduce((a, x) => a + x.gross, 0));
  const units = (l: SubOrder[]) => l.reduce((a, x) => a + x.lines.reduce((b, y) => b + y.qty, 0), 0);
  const startToday = new Date(new Date(now + 2 * 3600e3).toISOString().slice(0, 10) + "T00:00:00+02:00").getTime();
  const today = counted.filter((x) => Date.parse(x.createdAt) >= startToday);
  const chart = Array.from({ length: 14 }, (_, i) => {
    const d0 = startToday - (13 - i) * day;
    const l = counted.filter((x) => { const t = Date.parse(x.createdAt); return t >= d0 && t < d0 + day; });
    return { day: new Date(d0 + 3600e3).toISOString().slice(5, 10), sales: sum(l), orders: l.length };
  });
  // Price: in how many of my in-stock listings I'm the lowest price (the offer shoppers get by default).
  const idx = await getIndex();
  let listed = 0, soldOut = 0, best = 0;
  const notBest: { productId: string; name: string; brand: string; mine: number; lowest: number; by: string }[] = [];
  const map = await sellers();
  for (const [pid, list] of offers) {
    const mine = list.find((o) => o.sellerId === sellerId);
    if (!mine) continue;
    listed++;
    if (mine.stock <= 0) { soldOut++; continue; }
    const p = idx.byId.get(pid);
    const others = [...list.filter((o) => o.sellerId !== sellerId && o.stock > 0 && map.get(o.sellerId)?.status === "active").map((o) => ({ price: o.price, by: map.get(o.sellerId)?.name ?? "" })), ...(p?.inStock ? [{ price: p.price, by: "SuperYou" }] : [])];
    const low = others.length ? others.reduce((a, b) => (b.price < a.price ? b : a)) : null;
    if (!low || mine.price <= low.price) best++;
    else if (p) notBest.push({ productId: pid, name: p.name, brand: p.brand, mine: mine.price, lowest: low.price, by: low.by });
  }
  // Account health: parcels ready on time, cancellations, returns.
  const done = real.filter((x) => x.readyAt);
  const onTime = done.filter((x) => Date.parse(x.readyAt!) - Date.parse(x.createdAt) <= Math.max(1, seller?.prepHours ?? 24) * 3600e3).length;
  const cancelled = real.filter((x) => x.status === "cancelled").length, returned = real.filter((x) => x.status === "returned").length;
  const late = real.filter((x) => x.status === "new" && now - Date.parse(x.createdAt) > Math.max(1, seller?.prepHours ?? 24) * 3600e3).length;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const health = { onTimePct: done.length ? pct(onTime, done.length) : 100, cancelPct: pct(cancelled, real.length), returnPct: pct(returned, real.length), late, orders: real.length };
  const status = health.onTimePct < 90 || health.cancelPct > 2.5 || late > 0 ? (health.onTimePct < 80 || health.cancelPct > 5 ? "At risk" : "Fair") : "Good";
  const b = bal.get(sellerId) ?? { due: 0, pending: 0, dueIds: [] as string[], paid: 0 };
  // Payouts go out every Monday for what's due.
  const nextMonday = new Date(startToday + ((8 - new Date(startToday + 3 * 3600e3).getUTCDay()) % 7 || 7) * day).toISOString().slice(0, 10);
  return {
    sales: { today: sum(today), d7: sum(since(7)), d30: sum(since(30)), units30: units(since(30)), orders30: since(30).length },
    open: real.filter((x) => x.status === "new").length, ready: real.filter((x) => x.status === "ready").length,
    chart, listings: { listed, soldOut, best, active: listed - soldOut, bestPct: pct(best, listed - soldOut) }, notBest: notBest.sort((a, b2) => (a.mine - a.lowest) - (b2.mine - b2.lowest)).slice(0, 50),
    health: { ...health, status }, balance: { ...b, nextPayout: nextMonday }, holdDays: cfg.holdDays,
  };
}

/** Listing cards (marketplace copy): each card shows and adds the best in-stock offer, the same rule as the
 *  product page (lowest price, then fastest). With a seller filter, that seller's offer is shown instead. */
export async function applyBestOffers<T extends ProductLite & { id: string }>(cards: T[], baseDays: number, onlySeller?: string): Promise<(T & { seller?: string; mk: { seller: string; sellerSlug: string; days: number; n: number; from: number } })[]> {
  const [offers, map] = await Promise.all([allOffers(), sellers()]);
  return cards.map((c) => {
    const base = c.daysMax ?? baseDays;
    const opts = [
      ...(c.inStock && c.price > 0 ? [{ sid: SELF, name: SELF_SELLER.name, slug: SELF_SELLER.slug, price: c.price, days: base }] : []),
      ...(offers.get(c.id) ?? []).filter((o) => o.stock > 0 && map.get(o.sellerId)?.status === "active").map((o) => { const s = map.get(o.sellerId)!; return { sid: o.sellerId, name: s.name, slug: s.slug, price: o.price, days: base + Math.ceil(Math.max(0, s.prepHours) / 24), was: liveDeal(o) ? o.wasPrice : undefined }; }),
    ].sort((a, b) => a.price - b.price || a.days - b.days);
    if (!opts.length) return { ...c, mk: { seller: SELF_SELLER.name, sellerSlug: SELF_SELLER.slug, days: base, n: 0, from: c.price } };
    const pick = (onlySeller && opts.find((o) => o.slug === onlySeller)) || opts[0];
    const mk = { seller: pick.name, sellerSlug: pick.slug, days: pick.days, n: opts.length, from: opts[0].price };
    if (pick.sid === SELF) return { ...c, mk };
    return { ...c, id: `${c.id}${VSEP}${pick.sid}`, price: pick.price, compareAt: "was" in pick ? pick.was : undefined, match: undefined, matchWas: undefined, matchVs: undefined, inStock: true, seller: pick.name, mk };
  });
}

/** The shop's usual delivery time in days (Admin → Settings → delivery estimate, e.g. "2–3 days" → 3). */
export const baseDeliveryDays = (estimate: string | undefined) => Math.max(1, ...((estimate ?? "3").match(/\d+/g) ?? ["3"]).map(Number));
