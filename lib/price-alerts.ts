import "server-only";

import { db } from "@/lib/db";
import { fullName } from "@/lib/data/catalog";
import { siteUrl } from "@/lib/site-url";

// "Tell me if the price drops": a shopper leaves a WhatsApp number on a product; when its price falls
// below the price they saw, they get one WhatsApp message and the request is removed.
type Ask = { phone: string; name?: string; price: number; at: string };
const K = (id: string) => `pricealert:${id}`;
const ALL = "pricealert:ids";
const KEEP = 180 * 86400;

export async function addPriceAlert(productId: string, a: Ask) {
  const list = JSON.parse((await db.cmd<string | null>(["GET", K(productId)])) ?? "[]") as Ask[];
  const i = list.findIndex((x) => x.phone === a.phone);
  if (i >= 0) list[i] = a; else list.push(a);
  await db.cmd(["SET", K(productId), JSON.stringify(list.slice(-500)), "EX", String(KEEP)]);
  await db.cmd(["SADD", ALL, productId]);
  return list.length;
}

/** Daily: message everyone whose product is now cheaper than when they asked (in stock only). */
export async function sendPriceAlerts() {
  const ids = (await db.cmd<string[] | null>(["SMEMBERS", ALL])) ?? [];
  if (!ids.length) return 0;
  const live = await (await import("@/lib/pricing")).liveProducts();
  const wa = await import("@/lib/whatsapp");
  let sent = 0;
  for (const id of ids) {
    const raw = await db.cmd<string | null>(["GET", K(id)]);
    if (!raw) { await db.cmd(["SREM", ALL, id]); continue; }
    const p = live.byId.get(id);
    if (!p || !p.inStock) continue;
    const keep: Ask[] = [];
    for (const a of JSON.parse(raw) as Ask[]) {
      if (p.price < a.price - 0.005) {
        await wa.trigger("priceDrop", a.phone, { first_name: a.name || "there", product: fullName(p.brand, p.name), price: `$${p.price.toFixed(2)}`, link: `${siteUrl()}/products/${p.slug}/` }).catch(() => false);
        sent++;
      } else keep.push(a);
    }
    if (keep.length) await db.cmd(["SET", K(id), JSON.stringify(keep), "KEEPTTL"]);
    else (await db.cmd(["DEL", K(id)]), await db.cmd(["SREM", ALL, id]));
  }
  return sent;
}
