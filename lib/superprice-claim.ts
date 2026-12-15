import "server-only";

// "Found it cheaper?" on a product page: the shopper pastes the other shop's link and their WhatsApp number.
// When the link is a product page of a shop on our SuperPrice list, we read its price straight away
// (the shop's public product JSON), check it's the same item and in stock, and send a personal code on
// WhatsApp: that product at their price (matched; beatPct below when set), never below cost + marginPct and never
// more than maxOffPct off our price, plus a gift instead of an extra discount: Club points and a free sample pack. Anything we can't check automatically goes to the team on WhatsApp.
// Codes: SP + 6 digits, one product, up to maxUnits units, 48 hours, one order, only with that number.

import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { getIndex } from "@/lib/catalog";
import { getGrowth } from "@/lib/growth-store";
import { normPhone } from "@/lib/wa";
import { getSourcing } from "@/lib/site-store";
import { landed } from "@/lib/sourcing";
import { shopCode } from "@/lib/shop-codes";

export type SpClaim = { code: string; productId: string; name: string; price: number; was: number; theirs: number; site: string; url: string; phone: string; maxUnits: number; expires: string; createdAt: string; usedAt?: string; orderId?: string; gift?: { points: number; samples: number } };
export type CheckResult =
  | { status: "offer"; code: string; price: number; was: number; theirs: number; site: string; expires: string; sent: boolean; waNumber: string; gift: { points: number; samples: number } }
  | { status: "already"; ours: number; theirs: number; site: string }
  | { status: "review"; reason: string; waNumber: string };

const K = { code: (c: string) => `spc:${c.toUpperCase()}`, day: (p: string) => `spc:day:${p}:${new Date().toISOString().slice(0, 10)}` };
const HOURS = 48;
const r2 = (n: number) => Math.round(n * 100) / 100;
export const isSpCode = (c?: string) => !!c && /^SP\d{6}$/i.test(c.trim());

export async function getClaim(code: string): Promise<SpClaim | null> {
  const raw = await db.cmd<string | null>(["GET", K.code(code.trim())]).catch(() => null);
  return raw ? (JSON.parse(raw) as SpClaim) : null;
}

/** Is this SuperPrice code good for this order? */
export async function checkClaim(code: string, phone?: string): Promise<SpClaim | { error: string }> {
  const c = await getClaim(code);
  if (!c) return { error: "This code isn't valid" };
  if (c.usedAt) return { error: "This SuperPrice code was already used" };
  if (Date.parse(c.expires) < Date.now()) return { error: "This SuperPrice code has expired. Send us the link again for a new check." };
  if (phone && normPhone(phone) && normPhone(phone) !== c.phone) return { error: `This code works with the WhatsApp number it was sent to (ending ${c.phone.slice(-3)})` };
  return c;
}

export async function redeemClaim(code: string, orderId: string) {
  const c = await getClaim(code);
  if (!c || c.usedAt) return;
  await db.cmd(["SET", K.code(code), JSON.stringify({ ...c, usedAt: new Date().toISOString(), orderId }), "EX", 90 * 86400]);
}

export const giftText = (g?: { points: number; samples: number }) =>
  [g?.points ? `${g.points} SuperYou Club points` : "", g?.samples ? `a free pack of ${g.samples} samples` : ""].filter(Boolean).join(" + ") || "none";

const waNumber = () => (process.env.ORDERS_WHATSAPP || "96171512560").replace(/\D/g, "");

async function tellTeam(text: string, url: string) {
  const to = waNumber();
  await (await import("@/lib/whatsapp")).trigger("opsUpdate", to, { order_id: "SuperPrice check", update: text.replace(/\s+/g, " ").slice(0, 900), link: url }).catch(() => false);
}

type Variant = { id: number; title?: string; price: string; available?: boolean; barcode?: string | null; sku?: string | null };

/** Read a Shopify product page's price (the shop's public product JSON). */
async function readShopify(u: URL): Promise<{ title: string; vendor: string; variants: Variant[] } | null> {
  const path = u.pathname.replace(/\/$/, "");
  if (!/\/products\/[^/]+$/.test(path)) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`${u.origin}${path}.json`, { signal: ctl.signal, headers: { "user-agent": "Mozilla/5.0 (SuperYou price check)" } });
    if (!r.ok) return null;
    const j = (await r.json()) as { product?: { title: string; vendor: string; variants: Variant[] } };
    return j.product ?? null;
  } catch { return null; } finally { clearTimeout(t); }
}

export async function checkLink(input: { productId: string; url: string; phone: string; name?: string }): Promise<CheckResult> {
  const phone = normPhone(input.phone);
  const idx = await getIndex();
  const p = idx.byId.get(input.productId);
  const label = p ? `${p.brand} ${p.name}${p.variant ? ` · ${p.variant}` : p.size ? ` ${p.size}` : ""}` : input.productId;
  const review = async (reason: string): Promise<CheckResult> => {
    await tellTeam(`Price check request for ${label} (ours $${p?.price.toFixed(2) ?? "?"}) from +${phone}: ${reason}. Their link: ${input.url}`, `https://www.superyoulb.com/products/${p?.slug ?? ""}/`);
    return { status: "review", reason, waNumber: waNumber() };
  };
  if (!p || p.status !== "active") return review("product not found");
  let u: URL;
  try { u = new URL(input.url.trim()); } catch { return review("link not readable"); }
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  const cfg = (await getGrowth()).priceMatch;
  const site = cfg.sites.find((s) => s.enabled && (host === s.domain || host.endsWith(`.${s.domain}`)));
  if (!cfg.enabled) return review("SuperPrice is switched off");
  if (!site) return review(`${host} is not on our SuperPrice shop list`);
  // One automatic offer per number per day (the team still sees the rest).
  const n = await db.cmd<number>(["INCR", K.day(phone)]).catch(() => 1);
  await db.cmd(["EXPIRE", K.day(phone), 86400]).catch(() => null);
  if (n > 5) return review("more than 5 checks today from this number");
  const prod = await readShopify(u);
  if (!prod?.variants?.length) return review("could not read the price on that page");
  // The variant in the link, else the one that matches ours.
  const vid = u.searchParams.get("variant");
  const { bookOf, matchAll } = await import("@/lib/price-match");
  const book = bookOf([p], site.domain);
  const sp = { title: prod.title, vendor: prod.vendor, variants: prod.variants } as unknown as Parameters<typeof matchAll>[1];
  const cands = vid ? prod.variants.filter((v) => String(v.id) === vid) : prod.variants;
  const hit = cands.find((v) => matchAll(book, sp, v as never).some((m) => m.ids.includes(p.id) && (m.how === "barcode" || m.score >= 0.9)));
  if (!hit) return review(`could not confirm it's the same item (${prod.vendor} ${prod.title})`);
  if (hit.available === false) return review("it's out of stock at that shop");
  const theirs = r2(Number(hit.price));
  if (!(theirs > 0)) return review("no price on that page");
  // Our price today, exactly as the shopper sees it (sales and SuperPrice included).
  const live = (await (await import("@/lib/pricing")).liveProducts()).byId.get(p.id);
  const ours = r2(live?.price ?? p.price);
  if (theirs >= ours - 0.005) return { status: "already", ours, theirs, site: site.showName ? shopCode(site.label) : "that shop" };
  const sourcing = await getSourcing();
  const rule = sourcing.sources.find((x) => x.source.toLowerCase() === (p.source ?? "").toLowerCase());
  const known = !!p.cost && p.cost > 0;
  if (!known && !cfg.assumeMarginPct) return review("no cost on file for this product");
  const cost = !known ? p.price * (1 - cfg.assumeMarginPct / 100) : rule?.origin === "international" && rule.pricing ? landed(p.cost!, rule.pricing).landed : p.cost!;
  const floor = r2(cost * (1 + cfg.marginPct / 100));
  const cap = r2(p.price * (1 - cfg.maxOffPct / 100));
  const price = Math.max(r2(theirs * (1 - cfg.beatPct / 100)), floor, cap);
  if (price >= ours - 0.005) return review(`their price $${theirs.toFixed(2)} is below what we can offer`);
  const code = `SP${String(randomInt(0, 1_000_000)).padStart(6, "0")}`;
  const now = new Date();
  const g = await getGrowth();
  const gift = { points: g.club.enabled ? cfg.gift?.points ?? 0 : 0, samples: cfg.gift?.samples ?? 0 };
  const claim: SpClaim = { code, productId: p.id, name: label, price, was: ours, theirs, site: site.label, url: u.toString().slice(0, 500), phone, maxUnits: Math.max(1, cfg.maxUnits), expires: new Date(now.getTime() + HOURS * 3600e3).toISOString(), createdAt: now.toISOString(), gift };
  await db.cmd(["SET", K.code(code), JSON.stringify(claim), "EX", 7 * 86400]);
  // WhatsApp: the approved "personal_offer" template reaches any number ("use code X for $Y off …").
  const until = new Date(claim.expires).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Beirut" });
  const first = (input.name ?? "").trim().split(/\s+/)[0] || "there";
  const t = await (await import("@/lib/whatsapp")).sendTemplate({ to: phone, template: "personal_offer", language: "en", params: [first, code, `$${(ours - price).toFixed(2)}`, until], kind: "superprice" }).catch(() => null);
  await tellTeam(`SuperPrice code ${code} sent to +${phone}: ${label} at $${price.toFixed(2)} (ours $${ours.toFixed(2)}, ${site.label} $${theirs.toFixed(2)}). Gift: ${giftText(gift)}.`, u.toString());
  return { status: "offer", code, price, was: ours, theirs, site: site.showName ? shopCode(site.label) : "that shop", expires: claim.expires, sent: t?.status === "sent", waNumber: waNumber(), gift };
}
