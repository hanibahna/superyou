import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard, currentAdmin } from "@/lib/admin-auth";
import { honourDiscount } from "@/lib/orders";

// Admin → honour a discount on a cash-on-delivery order already placed (the courier collects the new total).
const schema = z.object({ name: z.string().min(2).max(80), code: z.string().max(40).optional(), percent: z.number().min(0).max(50).optional(), amount: z.number().min(0).max(1000).optional() }).refine((x) => (x.percent ?? 0) > 0 || (x.amount ?? 0) > 0, "Give a percent or an amount");

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminGuard("orders");
  if (denied) return denied;
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Send { name, code?, percent or amount }" }, { status: 400 });
  const me = (await currentAdmin())!;
  const r = await honourDiscount((await params).id, p.data, me.name);
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  return NextResponse.json({ ok: true, amount: r.amount, total: r.order.total, discounts: r.order.discounts });
}
