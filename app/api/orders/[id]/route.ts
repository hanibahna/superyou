import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getOrder, publicOrder } from "@/lib/orders";
import { MARKET } from "@/lib/market-mode";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const order = await getOrder((await params).id);
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const ok = order && t.length === order.accessToken.length && timingSafeEqual(Buffer.from(t), Buffer.from(order.accessToken));
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Shipped with a courier that has live tracking: ask it again if the last check is over an hour old.
  const fresh = order.status === "shipped" ? await (await import("@/lib/tracking")).refreshShipment(order, 60).catch(() => order) : order;
  // Marketplace copy: who sells each line, and one invoice per seller.
  if (MARKET) {
    const mk = await import("@/lib/market");
    const map = await mk.sellers();
    const name = (sid: string) => (sid === mk.SELF ? "SuperYou" : map.get(sid)?.name ?? "Seller");
    const pub = publicOrder(fresh);
    const sids = [...new Set(fresh.lines.filter((l) => !l.gift).map((l) => mk.splitCartId(l.productId).sellerId))];
    return NextResponse.json({ ...pub, lines: pub.lines.map((l) => ({ ...l, seller: name(mk.splitCartId(l.productId).sellerId) })), invoices: sids.map((sid) => ({ seller: name(sid), href: `/order/invoice/?id=${fresh.id}&t=${t}&s=${encodeURIComponent(sid)}` })), sellers: await sellerRows(fresh.id, fresh.status, sids, name) });
  }
  return NextResponse.json(publicOrder(fresh));
}

/** Each seller of the order, and whether the customer can rate them yet (their part delivered) or already did. */
async function sellerRows(orderId: string, status: string, sids: string[], name: (sid: string) => string) {
  const [mk, x] = await Promise.all([import("@/lib/market"), import("@/lib/market-extra")]);
  const subs = await mk.subsOfOrder(orderId);
  return Promise.all(sids.map(async (sid) => {
    const sub = subs.find((s) => s.sellerId === sid);
    const delivered = sub ? sub.status === "delivered" : status === "delivered";
    const r = await x.getRating(orderId, sid);
    return { id: sid, name: name(sid), delivered, stars: r?.stars ?? 0 };
  }));
}
