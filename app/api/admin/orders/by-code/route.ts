import { NextResponse, type NextRequest } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { getVoucher, orderIdsByPhone } from "@/lib/growth-store";
import { getOrder, listOrders } from "@/lib/orders";

// Admin → find the orders behind a personal code: orders that used it, and recent orders by the person it was given to.
export async function GET(req: NextRequest) {
  const denied = await adminGuard("orders");
  if (denied) return denied;
  const code = (req.nextUrl.searchParams.get("code") || "").trim().toUpperCase();
  if (!code) return NextResponse.json({ error: "Add ?code=" }, { status: 400 });
  const v = await getVoucher(code);
  const ids = new Set<string>();
  if (v?.owner && /\d/.test(v.owner)) for (const id of await orderIdsByPhone(v.owner, 10)) ids.add(id);
  const { orders: recent } = await listOrders(0, 150);
  for (const o of recent) if ((o.code || "").toUpperCase() === code || (o.discounts ?? []).some((d) => (d.code || "").toUpperCase() === code)) ids.add(o.id);
  const orders = (await Promise.all([...ids].map(getOrder))).filter((o) => !!o).map((o) => ({
    id: o!.id, createdAt: o!.createdAt, status: o!.status, paymentMethod: o!.paymentMethod, name: `${o!.customer.firstName} ${o!.customer.lastName ?? ""}`.trim(),
    subtotal: o!.subtotal, discounts: o!.discounts ?? [], delivery: o!.delivery, total: o!.total, code: o!.code,
    lines: o!.lines.map((l) => ({ name: l.name, qty: l.qty, lineTotal: l.lineTotal, gift: !!l.gift })),
  }));
  return NextResponse.json({ voucher: v ? { code: v.code, percent: v.percent, minSubtotal: v.minSubtotal, used: v.used, expires: v.expires } : null, orders });
}
