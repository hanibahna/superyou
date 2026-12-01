import "server-only";

// Emails for the WhatsApp price campaign: the offer details once the code is confirmed,
// then every update of the order placed with it. Plain text, sent from the shop's address (Resend).

import { sendEmail } from "@/lib/email";
import { getSettings } from "@/lib/site-store";
import { siteUrl } from "@/lib/site-url";
import type { WapCode } from "@/lib/waprice";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Beirut" });

export async function offerEmail(c: WapCode) {
  const s = await getSettings();
  const free = s.delivery.freeThreshold;
  const text = [
    `Hi ${c.name.split(" ")[0] || "there"},`,
    "",
    "Your SuperYou WhatsApp price is unlocked. Here is everything you need to know:",
    "",
    `Your code: ${c.code}`,
    `Valid until: ${day(c.expires)}`,
    "",
    "How it works",
    "• Your next order gets our WhatsApp price on every product in it, automatically at checkout.",
    `• Free delivery on orders over $${free}${s.delivery.fee > 0 ? ` (below that, delivery is $${s.delivery.fee.toFixed(2)})` : ""}.`,
    "• Pay on delivery. Delivery all over Lebanon in 2–5 working days.",
    "• One order per customer, with the WhatsApp number we sent the code to.",
    "• The WhatsApp price replaces other offers and codes on that order (it's already our best price for you).",
    "",
    `Shop now: ${siteUrl()}/`,
    "Questions about a product? Our pharmacist answers on WhatsApp for free.",
    "",
    "We'll email you each update of your order.",
    "",
    "The SuperYou team",
    `${s.store.email ? `${s.store.email} · ` : ""}${s.store.phone}`,
  ].join("\n");
  return sendEmail(c.email, "Your SuperYou WhatsApp price is unlocked", text);
}

type OrderLike = { id: string; status: string; total: number; delivery: number; discount?: number; accessToken: string; code?: string; lines: { name: string; qty: number; lineTotal: number }[]; customer: { firstName: string; email?: string }; shipment?: { courierName?: string; tracking?: string; link?: string } };

const HEAD: Record<string, string> = {
  placed: "We received your order",
  confirmed: "Your order is confirmed",
  packed: "Your order is packed",
  shipped: "Your order is on its way",
  delivered: "Your order was delivered",
  cancelled: "Your order was cancelled",
  returned: "Your return was received",
};

export async function orderEmail(o: OrderLike, event: string) {
  const to = o.customer.email;
  const head = HEAD[event];
  if (!to || !head) return false;
  const link = `${siteUrl()}/order/?id=${o.id}&t=${o.accessToken}`;
  const lines = o.lines.map((l) => `• ${l.qty} × ${l.name}  $${l.lineTotal.toFixed(2)}`).join("\n");
  const next: Record<string, string> = {
    placed: "We'll call you to confirm, then prepare it. Pay the driver when it arrives.",
    confirmed: "We're preparing your order now.",
    packed: "It leaves with our courier soon.",
    shipped: `${o.shipment?.courierName ? `Courier: ${o.shipment.courierName}. ` : ""}${o.shipment?.tracking ? `Tracking: ${o.shipment.tracking}. ` : ""}We'll call before arriving.`,
    delivered: "Thank you for choosing SuperYou! Reply to our WhatsApp any time for advice from our pharmacist.",
    cancelled: "If this is a mistake, reply to this email or message us on WhatsApp.",
    returned: "We'll be in touch about your refund.",
  };
  const text = [
    `Hi ${o.customer.firstName},`,
    "",
    `${head}: ${o.id}.`,
    next[event] ?? "",
    "",
    lines,
    ...((o.discount ?? 0) > 0 ? [`WhatsApp price savings: −$${(o.discount ?? 0).toFixed(2)}`] : []),
    `Delivery: ${o.delivery > 0 ? `$${o.delivery.toFixed(2)}` : "free"}`,
    `Total to pay: $${o.total.toFixed(2)}`,
    "",
    `See your order: ${o.shipment?.link || link}`,
    "",
    "The SuperYou team",
  ].join("\n");
  return sendEmail(to, `${head} · ${o.id}`, text);
}
