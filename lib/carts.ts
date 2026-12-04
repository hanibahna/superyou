import { fullName } from "@/lib/data/catalog";
import "server-only";

// Abandoned carts: saved when a shopper types their mobile number at checkout. If they don't
// finish, and they agreed to WhatsApp offers, they get one reminder with a link that refills
// their bag. Staff can also see every open cart in Admin → Abandoned carts.

import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { getOps } from "@/lib/ops-store";
import { siteUrl } from "@/lib/site-url";
import { normPhone } from "@/lib/wa";

export type SavedCart = {
  phone: string;
  name: string;
  items: { productId: string; qty: number; name: string; price: number }[];
  value: number;
  code?: string;
  consent: boolean; // agreed to WhatsApp offers
  lang: string;
  token: string;
  createdAt: string;
  updatedAt: string;
  status: "open" | "reminded" | "recovered";
  remindedAt?: string;
  /** Why no automatic reminder went out (no WhatsApp-offers tick, reminder switched off, send failed). */
  reminderNote?: string;
  clicks?: number; // the restore link was opened
  clickedAt?: string;
  contactedAt?: string; // a team member messaged them from the admin
  contactedBy?: string;
  orderId?: string;
  orderValue?: number;
};

// Funnel counters (all time): saved, reminded, reminder skipped/failed, link clicks, team follow-ups, recovered.
const stat = (field: string, by = 1) => db.cmd(["HINCRBY", "carts:stats", field, by]).catch(() => {});
export async function cartStats() {
  const raw = await db.cmd<string[] | Record<string, string> | null>(["HGETALL", "carts:stats"]).catch(() => null);
  const h: Record<string, number> = {};
  if (Array.isArray(raw)) for (let i = 0; i < raw.length; i += 2) h[raw[i]] = Number(raw[i + 1]);
  else if (raw) for (const [k, v] of Object.entries(raw)) h[k] = Number(v);
  return { saved: h.saved ?? 0, reminded: h.reminded ?? 0, skipped: h.skipped ?? 0, failed: h.failed ?? 0, clicks: h.clicks ?? 0, contacted: h.contacted ?? 0, recovered: h.recovered ?? 0, recoveredCents: h.recoveredCents ?? 0, orderedAnyway: h.orderedAnyway ?? 0 };
}

export async function saveCart(input: { phone: string; name: string; items: { productId: string; qty: number }[]; code?: string; consent: boolean; lang: string }) {
  const phone = normPhone(input.phone);
  if (!phone || !input.items.length) return null;
  const { liveProducts } = await import("@/lib/pricing");
  const live = await liveProducts();
  const items = input.items.map((i) => ({ ...i, p: live.byId.get(i.productId) })).filter((i) => i.p).map((i) => ({ productId: i.productId, qty: i.qty, name: `${fullName(i.p!.brand, i.p!.name)}`, price: i.p!.price }));
  if (!items.length) return null;
  const prev = await getCart(phone);
  const now = new Date().toISOString();
  const cart: SavedCart = {
    phone, name: input.name.slice(0, 80), items, value: +items.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2), code: input.code, consent: input.consent, lang: input.lang,
    token: prev?.status === "open" ? prev.token : randomBytes(9).toString("base64url"), createdAt: prev?.status === "open" ? prev.createdAt : now, updatedAt: now,
    status: "open",
  };
  if (prev && prev.status !== "open") await db.cmd(["DEL", `cart:tok:${prev.token}`]);
  if (!prev || prev.status !== "open") await stat("saved");
  if (prev?.status === "open") Object.assign(cart, { clicks: prev.clicks, clickedAt: prev.clickedAt, contactedAt: prev.contactedAt, contactedBy: prev.contactedBy });
  await db.pipeline([["SET", `cart:${phone}`, JSON.stringify(cart)], ["SET", `cart:tok:${cart.token}`, phone], ["ZADD", "carts", Date.now(), phone], ["ZADD", "carts:due", Date.now(), phone]]);
  if (input.consent) {
    const wa = await import("@/lib/whatsapp");
    await wa.upsertContact({ phone, name: cart.name, source: "checkout", offers: true }).catch(() => {});
  }
  return cart;
}

export async function getCart(phone: string): Promise<SavedCart | null> {
  const raw = await db.cmd<string | null>(["GET", `cart:${normPhone(phone)}`]);
  return raw ? (JSON.parse(raw) as SavedCart) : null;
}

/** The shopper ordered: a reminded cart counts as recovered, any other saved cart is removed. */
export async function cartConverted(phone: string, orderId: string) {
  const c = await getCart(phone);
  if (!c) return;
  // Recovered: after our reminder, a team member's message, or the shopper opening the saved-bag link.
  if (c.status === "reminded" || c.contactedAt || c.clickedAt) {
    const { getOrder } = await import("@/lib/orders");
    const value = (await getOrder(orderId).catch(() => null))?.total ?? c.value;
    await db.cmd(["SET", `cart:${c.phone}`, JSON.stringify({ ...c, status: "recovered", orderId, orderValue: value, updatedAt: new Date().toISOString() })]);
    await stat("recovered");
    await stat("recoveredCents", Math.round(value * 100));
  } else if (c.status === "open") {
    await stat("orderedAnyway");
    await db.pipeline([["DEL", `cart:${c.phone}`], ["DEL", `cart:tok:${c.token}`], ["ZREM", "carts", c.phone], ["ZREM", "carts:due", c.phone]]);
  }
  await db.cmd(["ZREM", "carts:due", c.phone]);
}

export async function cartByToken(token: string) {
  const phone = await db.cmd<string | null>(["GET", `cart:tok:${token.slice(0, 40)}`]);
  return phone ? getCart(phone) : null;
}

/** The saved-bag link was opened (counted once per cart for the funnel, every time on the cart). */
export async function cartClicked(c: SavedCart) {
  if (c.status === "recovered") return;
  if (!c.clicks) await stat("clicks");
  await db.cmd(["SET", `cart:${c.phone}`, JSON.stringify({ ...c, clicks: (c.clicks ?? 0) + 1, clickedAt: new Date().toISOString() })]);
}

/** A team member messaged the shopper from Admin → Abandoned carts. */
export async function cartContacted(phone: string, by: string) {
  const c = await getCart(phone);
  if (!c || c.status === "recovered") return;
  if (!c.contactedAt) await stat("contacted");
  await db.cmd(["SET", `cart:${c.phone}`, JSON.stringify({ ...c, contactedAt: new Date().toISOString(), contactedBy: by })]);
}

export async function listCarts(limit = 300): Promise<SavedCart[]> {
  const phones = await db.cmd<string[]>(["ZREVRANGE", "carts", 0, limit - 1]);
  const raws = phones.length ? await db.pipeline(phones.map((p) => ["GET", `cart:${p}`])) : [];
  return raws.filter(Boolean).map((r) => JSON.parse(r as string) as SavedCart);
}

export async function deleteCart(phone: string) {
  const c = await getCart(phone);
  if (c) await db.pipeline([["DEL", `cart:${c.phone}`], ["DEL", `cart:tok:${c.token}`], ["ZREM", "carts", c.phone], ["ZREM", "carts:due", c.phone]]);
}

export const restoreLink = (c: SavedCart) => `${siteUrl()}${c.lang && c.lang !== "en" ? `/${c.lang}` : ""}/cart/?restore=${c.token}`;

/** Send due reminders. Runs from the daily job and, at most every 10 minutes, after shop activity. */
export async function sweepCarts(force = false) {
  const now = Date.now();
  if (!force) {
    const last = Number((await db.cmd<string | null>(["GET", "carts:sweep"])) ?? 0);
    if (now - last < 10 * 60_000) return 0;
  }
  await db.cmd(["SET", "carts:sweep", String(now)]);
  const ops = await getOps();
  if (!ops.carts.enabled) return 0;
  const phones = await db.cmd<string[]>(["ZRANGEBYSCORE", "carts:due", now - ops.carts.maxAgeHours * 3600_000, now - ops.carts.afterHours * 3600_000, "LIMIT", 0, 100]);
  let sent = 0;
  const wa = await import("@/lib/whatsapp");
  for (const p of phones) {
    await db.cmd(["ZREM", "carts:due", p]);
    const c = await getCart(p);
    if (!c || c.status !== "open") continue;
    // No automatic message without the WhatsApp-offers tick: the cart stays open with a note so the team can follow up.
    if (!c.consent) {
      await db.cmd(["SET", `cart:${c.phone}`, JSON.stringify({ ...c, reminderNote: "No reminder: didn't tick WhatsApp offers. Message them yourself if it suits." })]);
      await stat("skipped");
      continue;
    }
    const ok = await wa.trigger("cartReminder", c.phone, {
      first_name: c.name.split(" ")[0] || "there", items: c.items.map((i) => `${i.qty}× ${i.name}`).join(", ").slice(0, 500), total: `$${c.value.toFixed(2)}`, link: restoreLink(c),
    });
    if (ok) {
      sent++;
      await stat("reminded");
      await db.cmd(["SET", `cart:${c.phone}`, JSON.stringify({ ...c, status: "reminded", remindedAt: new Date().toISOString(), reminderNote: undefined })]);
    } else {
      // Only marked reminded when WhatsApp accepted the message; otherwise say why.
      const cfg = await wa.getWaConfig().catch(() => null);
      const why = !cfg?.live ? "WhatsApp is in test mode" : !cfg.automations.cartReminder?.enabled ? "the cart reminder is switched off in WhatsApp" : "WhatsApp didn't accept the message";
      await db.cmd(["SET", `cart:${c.phone}`, JSON.stringify({ ...c, reminderNote: `Reminder not sent: ${why}. Message them yourself.` })]);
      await stat("failed");
    }
  }
  // Forget carts older than 30 days.
  const stale = await db.cmd<string[]>(["ZRANGEBYSCORE", "carts:due", "-inf", now - ops.carts.maxAgeHours * 3600_000, "LIMIT", 0, 500]);
  if (stale.length) await db.cmd(["ZREM", "carts:due", ...stale]);
  const old = await db.cmd<string[]>(["ZRANGEBYSCORE", "carts", "-inf", now - 30 * 864e5, "LIMIT", 0, 200]);
  for (const p of old) await deleteCart(p);
  return sent;
}
