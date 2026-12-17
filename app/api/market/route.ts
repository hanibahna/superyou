import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { MARKET } from "@/lib/market-mode";
import { getOrder } from "@/lib/orders";
import { limited } from "@/lib/ratelimit";

// Marketplace copy, customer side: rate a seller after delivery, ask a question about a product.
export const dynamic = "force-dynamic";

const act = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rate"), orderId: z.string().max(40), t: z.string().max(100), sellerId: z.string().max(60), stars: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal("ask"), productId: z.string().max(80), q: z.string().trim().min(8).max(400), name: z.string().trim().max(40).optional() }),
]);

export async function GET(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const ids = (req.nextUrl.searchParams.get("qa") ?? "").split(",").filter(Boolean).slice(0, 20);
  const { publicQa } = await import("@/lib/market-extra");
  return NextResponse.json({ items: await publicQa(ids) });
}

export async function POST(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = act.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please check what you typed" }, { status: 400 });
  const a = b.data;
  const x = await import("@/lib/market-extra");
  if (a.action === "ask") {
    const stop = await limited(req, "mk-ask", 10);
    if (stop) return stop;
    // No phone numbers or links in public questions.
    if (/https?:\/\/|www\.|\+?\d[\d\s-]{7,}/i.test(a.q)) return NextResponse.json({ error: "Please leave out links and phone numbers." }, { status: 400 });
    await x.askQuestion(a.productId, a.q, a.name || undefined);
    return NextResponse.json({ ok: true });
  }
  // Rating: only the person holding the order link, only for a seller whose part was delivered.
  const o = await getOrder(a.orderId);
  if (!o || a.t.length !== o.accessToken.length || !timingSafeEqual(Buffer.from(a.t), Buffer.from(o.accessToken))) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  const mk = await import("@/lib/market");
  const sub = (await mk.subsOfOrder(o.id)).find((s) => s.sellerId === a.sellerId);
  const delivered = sub ? sub.status === "delivered" : a.sellerId === mk.SELF && o.status === "delivered";
  if (!delivered) return NextResponse.json({ error: "You can rate a seller once your order has been delivered." }, { status: 400 });
  const r = await x.rateSeller({ orderId: o.id, sellerId: a.sellerId, stars: a.stars, ...(a.comment ? { comment: a.comment } : {}) });
  return NextResponse.json({ ok: true, already: r === "done" });
}
