import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { MARKET } from "@/lib/market-mode";
import { getOrder } from "@/lib/orders";
import { limited } from "@/lib/ratelimit";
import { createReturn, publicReturn, REASONS, returnable, RETURN_DAYS } from "@/lib/market-returns";

// Customer returns and SuperYou Guarantee claims, from the order page (order id + its private link token).
async function orderFor(req: NextRequest, id: string, t: string) {
  const o = await getOrder(id);
  return o && t.length === o.accessToken.length && timingSafeEqual(Buffer.from(t), Buffer.from(o.accessToken)) ? o : null;
}

export async function GET(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const o = await orderFor(req, req.nextUrl.searchParams.get("id") ?? "", req.nextUrl.searchParams.get("t") ?? "");
  if (!o) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const info = await returnable(o);
  return NextResponse.json({ ...info, windowDays: RETURN_DAYS, reasons: Object.entries(REASONS).map(([k, v]) => ({ key: k, label: v.label })), status: o.status });
}

const schema = z.object({
  id: z.string().max(40), t: z.string().max(80),
  items: z.array(z.object({ productId: z.string().max(100), qty: z.number().int().min(1).max(50) })).min(1).max(40),
  reason: z.enum(["changed_mind", "damaged", "wrong", "expired", "faulty", "not_received"]),
  note: z.string().max(600).default(""),
  refundVia: z.enum(["whish", "credit", "cash"]),
  photo: z.string().max(2_200_000).regex(/^data:image\/(jpeg|png|webp|heic);base64,/).optional(),
});

export async function POST(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const tooMany = await limited(req, "returns", 10);
  if (tooMany) return tooMany;
  const b = schema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please check the form" }, { status: 400 });
  const o = await orderFor(req, b.data.id, b.data.t);
  if (!o) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  try {
    const r = await createReturn(o, b.data);
    return NextResponse.json({ ok: true, request: publicReturn(r) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
