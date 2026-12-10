import "server-only";

// WhatsApp price launch offer (Admin → Growth & loyalty → WhatsApp price; switched on by its pricing scenario).
// A shopper gives name, email and WhatsApp number; we send a code to that WhatsApp. The code prices every
// product in ONE order at cost + the set margin (7%), free delivery over the shop's threshold. One order per
// client: a phone number or email that already used it can't get it again. The code only works with the
// WhatsApp number it was sent to.

import { randomBytes, randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { getGrowth } from "@/lib/growth-store";
import { defaultWaPrice, type WaPrice } from "@/lib/growth";
import { normPhone } from "@/lib/wa";

export type WapCode = {
  code: string; name: string; email: string; phone: string; consent: boolean;
  createdAt: string; expires: string; sentVia?: "template" | "chat"; sentAt?: string;
  verifiedAt?: string; usedAt?: string; orderId?: string; rid: string;
};

const META = "https://graph.facebook.com/v21.0";
export const AUTH_TEMPLATE = "superyou_code";
const K = { code: (c: string) => `wap:c:${c}`, phone: (p: string) => `wap:p:${p}`, rid: (r: string) => `wap:r:${r}`, usedPhones: "wap:used:phones", usedEmails: "wap:used:emails", stats: "wap:stats", list: "wap:list" };

export const isWaCode = (c?: string) => !!c && /^SY\d{6}$/i.test(c.trim());

export async function waPriceConfig(): Promise<WaPrice> {
  const g = await getGrowth();
  return { ...defaultWaPrice, ...g.waPrice };
}

/** Price per unit in a WhatsApp-price order: cost + margin, rounded up to the cent. */
export const waTarget = (cost: number | undefined, marginPct: number) => (typeof cost === "number" && cost > 0 ? Math.ceil((cost / (1 - marginPct / 100)) * 100) / 100 : undefined);

export async function getCode(code: string): Promise<WapCode | null> {
  const raw = await db.cmd<string | null>(["GET", K.code(code.trim().toUpperCase())]).catch(() => null);
  return raw ? (JSON.parse(raw) as WapCode) : null;
}
async function saveCode(c: WapCode, ttlDays: number) {
  const ex = Math.max(86400, Math.round(ttlDays * 86400) + 30 * 86400); // kept a month after it ends, for reports
  await db.pipeline([["SET", K.code(c.code), JSON.stringify(c), "EX", ex], ["SET", K.phone(c.phone), c.code, "EX", ex], ["SET", K.rid(c.rid), c.code, "EX", ex]]);
}

export async function alreadyUsed(phone: string, email: string) {
  const [p, e] = await db.pipeline([["SISMEMBER", K.usedPhones, phone], ["SISMEMBER", K.usedEmails, email.toLowerCase()]]).catch(() => [0, 0]);
  return !!p || (!!email && !!e);
}

/** Is this code good for this order? phone = the order's phone (checked at checkout; optional in the bag). */
export async function checkCode(raw: string, phone?: string): Promise<{ rec: WapCode; cfg: WaPrice } | { error: string }> {
  const cfg = await waPriceConfig();
  if (!cfg.enabled) return { error: "The WhatsApp price offer has ended" };
  const rec = await getCode(raw);
  if (!rec) return { error: "This code isn't valid" };
  if (rec.usedAt) return { error: "This WhatsApp price code was already used (one order per customer)" };
  if (Date.parse(rec.expires) < Date.now()) return { error: "This WhatsApp price code has expired" };
  if (phone && normPhone(phone) && normPhone(phone) !== rec.phone) return { error: `This code works with the WhatsApp number it was sent to (ending ${rec.phone.slice(-3)}). Use that number for the order.` };
  if (phone && (await alreadyUsed(normPhone(phone), ""))) return { error: "This number already ordered with the WhatsApp price (one order per customer)" };
  return { rec, cfg };
}

const stat = (field: string, by = 1) => db.cmd(["HINCRBY", K.stats, field, by]).catch(() => {});

/** Send the code to WhatsApp: the authentication template when Meta approved it, else free text (works only
 *  inside a 24-hour chat window). Returns how it went out, or null. */
async function deliver(c: WapCode): Promise<"template" | "chat" | null> {
  return pushCode(c.phone, c.code, await codeText(c), "waprice", c.name, `WhatsApp price code ${c.code}`);
}

/** Push a code to a WhatsApp number: the authentication template (works any time once Meta approved it), else a
 *  free-text message (only reaches people who wrote to us in the last 24 hours). Returns how it went out, or null. */
export async function pushCode(phone: string, code: string, text: string, kind: string, name = "", logText = text): Promise<"template" | "chat" | null> {
  if (process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
    const r = await fetch(`${META}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "template", template: { name: AUTH_TEMPLATE, language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: code }] }, { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] }] } }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && d?.messages?.[0]?.id) {
      const { log } = await import("@/lib/whatsapp");
      await log({ id: d.messages[0].id, to: phone, name, template: AUTH_TEMPLATE, text: logText, kind, status: "sent", at: new Date().toISOString() }).catch(() => {});
      return "template";
    }
  }
  const { sendText } = await import("@/lib/whatsapp");
  const r = await sendText(phone, text, kind);
  return r.error ? null : "chat";
}

/** The number shoppers message us on (tap-to-WhatsApp links). */
export const waNumber = () => (process.env.WHATSAPP_DISPLAY_NUMBER || "96176628656").replace(/\D/g, "");

async function codeText(c: WapCode) {
  const free = (await (await import("@/lib/site-store")).getSettings().catch(() => null))?.delivery.freeThreshold ?? 100;
  return `Hi ${c.name.split(" ")[0] || "there"}! Your SuperYou WhatsApp price code: *${c.code}*\n\nIt gives your first order our WhatsApp price on every product, ${free > 0 ? `with free delivery over $${free}` : "with delivery across Lebanon"}. One order, valid until ${c.expires.slice(0, 10)}, with this WhatsApp number.\n\nEnter it on superyoulb.com in the pop-up or at checkout.`;
}

/** Pop-up step 1: name, email, WhatsApp number. Creates (or re-sends) the code. */
export async function startOffer(input: { name: string; email: string; phone: string; consent: boolean }) {
  const cfg = await waPriceConfig();
  if (!cfg.enabled) return { error: "The WhatsApp price offer has ended" };
  const phone = normPhone(input.phone);
  if (!phone) return { error: "Please check your WhatsApp number" };
  const email = input.email.trim().toLowerCase();
  if (await alreadyUsed(phone, email)) return { error: "You've already enjoyed your WhatsApp price (one order per customer). Thank you!" };
  const existing = await db.cmd<string | null>(["GET", K.phone(phone)]).catch(() => null);
  let c = existing ? await getCode(existing) : null;
  if (c && (c.usedAt || Date.parse(c.expires) < Date.now())) c = null;
  if (!c) {
    const code = `SY${String(randomInt(0, 1_000_000)).padStart(6, "0")}`;
    c = { code, name: input.name.trim().slice(0, 80), email, phone, consent: input.consent, createdAt: new Date().toISOString(), expires: new Date(Date.now() + cfg.validDays * 864e5).toISOString(), rid: randomBytes(4).toString("hex").toUpperCase().slice(0, 6) };
    await db.cmd(["ZADD", K.list, Date.now(), code]).catch(() => {});
    await stat("signups");
  } else {
    c = { ...c, name: input.name.trim().slice(0, 80) || c.name, email: email || c.email, consent: c.consent || input.consent };
  }
  // Contact list: the consent box decides offers (order updates are always allowed for a customer).
  const wa = await import("@/lib/whatsapp");
  await wa.upsertContact({ phone, name: c.name, email: c.email || undefined, source: "WhatsApp price", updates: true, ...(input.consent ? { offers: true } : {}) }).catch(() => {});
  if (email) await db.cmd(["ZADD", "subscribers", Date.now(), email]).catch(() => {});
  const via = await deliver(c);
  if (via) (c.sentVia = via), (c.sentAt = new Date().toISOString()), await stat("sent");
  await saveCode(c, cfg.validDays);
  return { ok: true as const, sent: via === "template", rid: c.rid, phoneEnd: phone.slice(-3), waNumber: waNumber() };
}

/** Webhook: the shopper sent us "WP-XXXXXX" from WhatsApp (when the code couldn't be pushed). Bound to the sender. */
export async function tapRequest(from: string, text: string): Promise<boolean> {
  const m = text.match(/\bWP-([A-Z0-9]{6})\b/i);
  if (!m) return false;
  const code = await db.cmd<string | null>(["GET", K.rid(m[1].toUpperCase())]).catch(() => null);
  const c = code ? await getCode(code) : null;
  if (!c) return false;
  const sender = normPhone(from);
  const cfg = await waPriceConfig();
  if (!cfg.enabled) return false;
  if (sender && sender !== c.phone) {
    // They typed another number in the pop-up: the code follows the WhatsApp that asked for it.
    if (await alreadyUsed(sender, "")) return false;
    await db.cmd(["DEL", K.phone(c.phone)]).catch(() => {});
    c.phone = sender;
  }
  const { sendText } = await import("@/lib/whatsapp");
  const r = await sendText(c.phone, await codeText(c), "waprice");
  if (!r.error) (c.sentVia = "chat"), (c.sentAt = new Date().toISOString()), await stat("sent");
  await saveCode(c, cfg.validDays);
  return true;
}

/** Pop-up step 2: the shopper types the code from WhatsApp. */
export async function verifyOffer(raw: string) {
  const ok = await checkCode(raw);
  if ("error" in ok) return ok;
  const { rec, cfg } = ok;
  if (!rec.verifiedAt) {
    rec.verifiedAt = new Date().toISOString();
    await saveCode(rec, cfg.validDays);
    await stat("verified");
    if (cfg.emailUpdates && rec.email) await (await import("@/lib/waprice-email")).offerEmail(rec).catch((e) => console.error("[waprice email]", e));
  }
  return { ok: true as const, code: rec.code, expires: rec.expires, name: rec.name.split(" ")[0] };
}

/** Has the pop-up's request been answered on WhatsApp yet? (pop-up polls while the shopper is in WhatsApp) */
export async function requestSent(rid: string) {
  const code = await db.cmd<string | null>(["GET", K.rid(rid.toUpperCase())]).catch(() => null);
  const c = code ? await getCode(code) : null;
  return !!c?.sentAt;
}

/** The order was placed with the code: one order per client from now on. */
export async function redeem(code: string, orderId: string, phone: string, email: string, total: number) {
  const c = await getCode(code);
  if (!c) return;
  c.usedAt = new Date().toISOString();
  c.orderId = orderId;
  const cfg = await waPriceConfig();
  await saveCode(c, cfg.validDays);
  await db.pipeline([
    ["SADD", K.usedPhones, c.phone], ["SADD", K.usedPhones, normPhone(phone) || c.phone],
    ...(c.email ? [["SADD", K.usedEmails, c.email]] : []), ...(email ? [["SADD", K.usedEmails, email.toLowerCase()]] : []),
    ["HINCRBY", K.stats, "orders", 1], ["HINCRBYFLOAT", K.stats, "revenue", String(total)],
  ]).catch(() => {});
}

/** The largest true "up to X% off" for the pop-up: across products in stock, regular price vs the WhatsApp price. */
export async function upToPct(): Promise<number> {
  const cached = await db.cmd<string | null>(["GET", "wap:upto"]).catch(() => null);
  if (cached) return Number(cached);
  const cfg = await waPriceConfig();
  const [{ liveProducts }, { getIndex }] = await Promise.all([import("@/lib/pricing"), import("@/lib/catalog")]);
  const [live, idx] = await Promise.all([liveProducts(), getIndex()]);
  const pcts: number[] = [];
  for (const p of live.list) {
    if (!p.inStock) continue;
    const t = waTarget(idx.byId.get(p.id)?.cost, cfg.marginPct);
    const ref = p.price; // against what the shopper sees now, not a crossed-out price
    if (t && t < p.price && ref > 0) pcts.push((1 - t / ref) * 100);
  }
  // A few odd items shouldn't set the headline: use the 95th percentile, rounded down.
  pcts.sort((a, b) => a - b);
  const v = pcts.length ? Math.floor(pcts[Math.floor(pcts.length * 0.95)] ?? 0) : 0;
  await db.cmd(["SET", "wap:upto", String(v), "EX", 3600]).catch(() => {});
  return v;
}

export async function stats() {
  const h = await db.cmd<string[] | Record<string, string>>(["HGETALL", K.stats]).catch(() => []);
  const o: Record<string, number> = {};
  if (Array.isArray(h)) for (let i = 0; i < h.length; i += 2) o[h[i]] = Number(h[i + 1]);
  else for (const [k, v] of Object.entries(h ?? {})) o[k] = Number(v);
  const codes = await db.cmd<string[]>(["ZREVRANGE", K.list, 0, 49]).catch(() => []);
  const recs = codes.length ? (await db.pipeline(codes.map((c) => ["GET", K.code(c)]))).filter(Boolean).map((r) => JSON.parse(r as string) as WapCode) : [];
  return { stats: o, recent: recs.map((r) => ({ code: r.code, name: r.name, phone: r.phone, email: r.email, consent: r.consent, createdAt: r.createdAt, sentVia: r.sentVia, verifiedAt: r.verifiedAt, usedAt: r.usedAt, orderId: r.orderId })) };
}

/** Admin: create the authentication template Meta needs to push codes (approved quickly, usually minutes). */
export async function createAuthTemplate() {
  const r = await fetch(`${META}/${process.env.WHATSAPP_WABA_ID}/message_templates`, {
    method: "POST", headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: AUTH_TEMPLATE, language: "en", category: "AUTHENTICATION", components: [{ type: "BODY", add_security_recommendation: true }, { type: "BUTTONS", buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy code" }] }] }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.error_user_msg || d?.error?.message || `Error ${r.status}`);
  return d;
}
