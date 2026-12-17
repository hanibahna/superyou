import "server-only";

// Marketplace copy: seller ratings, product questions, seller ↔ SuperYou messages, new-product requests
// and seller password changes. Everything lives under mkt:* keys (prefixed mk: by lib/db-core).

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { getAccount, getSeller, saveSeller, SELF, sellers, type Seller } from "@/lib/market";

const j = <T,>(s: string | null | undefined): T | null => { if (!s) return null; try { return JSON.parse(s) as T; } catch { return null; } };
const id = () => randomBytes(6).toString("hex");
const now = () => new Date().toISOString();

// ── Seller ratings (one per seller per order, after delivery) ──
export type Rating = { orderId: string; sellerId: string; stars: number; comment?: string; at: string };
export async function getRating(orderId: string, sellerId: string) { return j<Rating>(await db.cmd<string | null>(["HGET", "mkt:rate", `${orderId}:${sellerId}`])); }
export async function rateSeller(r: Omit<Rating, "at">): Promise<"ok" | "done"> {
  const ok = await db.cmd<number>(["HSETNX", "mkt:rate", `${r.orderId}:${r.sellerId}`, JSON.stringify({ ...r, at: now() })]);
  if (ok !== 1) return "done";
  const s = await getSeller(r.sellerId);
  if (s && r.sellerId !== SELF) {
    const n = (s.ratings ?? 0) + 1;
    await saveSeller({ ...(s as Seller), ratings: n, rating: +(((s.rating ?? 0) * (n - 1) + r.stars) / n).toFixed(2) });
  }
  await db.cmd(["ZADD", `mkt:rate:s:${r.sellerId}`, String(Date.now()), `${r.orderId}:${r.sellerId}`]);
  return "ok";
}
export async function ratingsOf(sellerId: string, n = 20): Promise<Rating[]> {
  const keys = (await db.cmd<string[]>(["ZREVRANGE", `mkt:rate:s:${sellerId}`, "0", String(n - 1)])) ?? [];
  if (!keys.length) return [];
  const vals = (await db.cmd<(string | null)[]>(["HMGET", "mkt:rate", ...keys])) ?? [];
  return vals.map((v) => j<Rating>(v)).filter((x): x is Rating => !!x);
}

// ── Product questions: asked on the product page, answered by any seller of it (or SuperYou), shown once answered ──
export type Answer = { by: string; byName: string; a: string; at: string };
export type Question = { id: string; productId: string; q: string; name?: string; at: string; answers: Answer[]; hidden?: boolean };
async function qaOf(productId: string) { return j<Question[]>(await db.cmd<string | null>(["HGET", "mkt:qa", productId])) ?? []; }
async function saveQa(productId: string, list: Question[]) { await db.cmd(["HSET", "mkt:qa", productId, JSON.stringify(list.slice(-100))]); }
export async function askQuestion(productId: string, q: string, name?: string) {
  const list = await qaOf(productId);
  const item: Question = { id: id(), productId, q, ...(name ? { name } : {}), at: now(), answers: [] };
  await saveQa(productId, [...list, item]);
  await db.cmd(["HSET", "mkt:qa:open", `${productId}|${item.id}`, item.at]);
  return item;
}
export async function answerQuestion(productId: string, qid: string, by: string, a: string) {
  const list = await qaOf(productId);
  const q = list.find((x) => x.id === qid);
  if (!q) return false;
  const byName = by === SELF ? "SuperYou" : (await getSeller(by))?.name ?? "Seller";
  q.answers = [...q.answers.filter((x) => x.by !== by), { by, byName, a, at: now() }];
  await saveQa(productId, list);
  await db.cmd(["HDEL", "mkt:qa:open", `${productId}|${qid}`]);
  return true;
}
export async function hideQuestion(productId: string, qid: string) {
  const list = await qaOf(productId);
  const q = list.find((x) => x.id === qid);
  if (!q) return;
  q.hidden = true;
  await saveQa(productId, list);
  await db.cmd(["HDEL", "mkt:qa:open", `${productId}|${qid}`]);
}
/** What the product page shows: answered, not hidden. */
export async function publicQa(productIds: string[]) {
  if (!productIds.length) return [];
  const vals = (await db.cmd<(string | null)[]>(["HMGET", "mkt:qa", ...productIds])) ?? [];
  return vals.flatMap((v) => j<Question[]>(v) ?? []).filter((q) => !q.hidden && q.answers.length).map((q) => ({ id: q.id, q: q.q, at: q.at, answers: q.answers.map(({ byName, a, at }) => ({ byName, a, at })) }));
}
/** Questions on the given products (a seller's listings, or every product for SuperYou). */
export async function questionsFor(productIds: string[]) {
  if (!productIds.length) return [];
  const out: Question[] = [];
  for (let i = 0; i < productIds.length; i += 200) {
    const vals = (await db.cmd<(string | null)[]>(["HMGET", "mkt:qa", ...productIds.slice(i, i + 200)])) ?? [];
    for (const v of vals) out.push(...(j<Question[]>(v) ?? []).filter((q) => !q.hidden));
  }
  return out.sort((a, b) => Number(a.answers.length > 0) - Number(b.answers.length > 0) || b.at.localeCompare(a.at));
}
export async function openQuestions(): Promise<Question[]> {
  const flat = (await db.cmd<string[]>(["HGETALL", "mkt:qa:open"])) ?? [];
  const pids = [...new Set(flat.filter((_, i) => i % 2 === 0).map((k) => k.split("|")[0]))];
  return (await questionsFor(pids)).filter((q) => !q.answers.length);
}

// ── Messages between a seller and SuperYou ──
export type Msg = { from: "seller" | "superyou"; text: string; at: string };
export type Thread = { msgs: Msg[]; readSeller?: string; readAdmin?: string };
export async function thread(sellerId: string): Promise<Thread> { return j<Thread>(await db.cmd<string | null>(["HGET", "mkt:msg", sellerId])) ?? { msgs: [] }; }
export async function postMessage(sellerId: string, from: Msg["from"], text: string) {
  const t = await thread(sellerId);
  const at = now();
  t.msgs = [...t.msgs, { from, text, at }].slice(-200);
  if (from === "seller") t.readSeller = at; else t.readAdmin = at;
  await db.cmd(["HSET", "mkt:msg", sellerId, JSON.stringify(t)]);
}
export async function markRead(sellerId: string, who: Msg["from"]) {
  const t = await thread(sellerId);
  if (who === "seller") t.readSeller = now(); else t.readAdmin = now();
  await db.cmd(["HSET", "mkt:msg", sellerId, JSON.stringify(t)]);
}
export const unread = (t: Thread, who: Msg["from"]) => t.msgs.filter((m) => m.from !== who && m.at > ((who === "seller" ? t.readSeller : t.readAdmin) ?? "")).length;
export async function allThreads(): Promise<{ seller: Seller; thread: Thread }[]> {
  const [flat, map] = await Promise.all([db.cmd<string[]>(["HGETALL", "mkt:msg"]), sellers()]);
  const out: { seller: Seller; thread: Thread }[] = [];
  for (let i = 0; i + 1 < (flat ?? []).length; i += 2) { const s = map.get(flat![i]); const t = j<Thread>(flat![i + 1]); if (s && t) out.push({ seller: s, thread: t }); }
  return out.sort((a, b) => (b.thread.msgs.at(-1)?.at ?? "").localeCompare(a.thread.msgs.at(-1)?.at ?? ""));
}

// ── New product requests (a product that is not in the catalogue yet) ──
export type ProductRequest = {
  id: string; sellerId: string; at: string; status: "new" | "approved" | "declined";
  brand: string; name: string; size: string; barcode: string; category: string; price: number; stock: number;
  image?: string; link?: string; description?: string; note?: string; productId?: string; reply?: string;
};
export async function addRequest(r: Omit<ProductRequest, "id" | "at" | "status">) {
  const item: ProductRequest = { ...r, id: id(), at: now(), status: "new" };
  await db.cmd(["HSET", "mkt:req", item.id, JSON.stringify(item)]);
  return item;
}
export async function requests(): Promise<ProductRequest[]> {
  const vals = (await db.cmd<string[]>(["HVALS", "mkt:req"])) ?? [];
  return vals.map((v) => j<ProductRequest>(v)).filter((x): x is ProductRequest => !!x).sort((a, b) => b.at.localeCompare(a.at));
}
export async function getRequest(rid: string) { return j<ProductRequest>(await db.cmd<string | null>(["HGET", "mkt:req", rid])); }
export async function saveRequest(r: ProductRequest) { await db.cmd(["HSET", "mkt:req", r.id, JSON.stringify(r)]); }

// ── Seller password change ──
export async function changePassword(email: string, current: string, next: string): Promise<boolean> {
  const a = await getAccount(email);
  if (!a) return false;
  const want = Buffer.from(a.hash, "hex"), got = Buffer.from(scryptSync(current, a.salt, 32).toString("hex"), "hex");
  if (want.length !== got.length || !timingSafeEqual(want, got)) return false;
  const salt = randomBytes(16).toString("hex");
  await db.cmd(["HSET", "mkt:acct", a.email, JSON.stringify({ ...a, salt, hash: scryptSync(next, salt, 32).toString("hex") })]);
  return true;
}
