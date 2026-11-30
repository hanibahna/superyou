import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { liveProducts } from "@/lib/pricing";
import { addPriceAlert } from "@/lib/price-alerts";
import { normPhone } from "@/lib/wa";

// A shopper asks to be told on WhatsApp when a product's price drops.
export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "pricealert", 20);
  if (tooMany) return tooMany;
  const b = z.object({ productId: z.string().max(80), phone: z.string().max(30), name: z.string().max(60).optional() }).safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please check your details" }, { status: 400 });
  const phone = normPhone(b.data.phone);
  if (!phone) return NextResponse.json({ error: "Please check the WhatsApp number" }, { status: 400 });
  const p = (await liveProducts()).byId.get(b.data.productId);
  if (!p) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  await addPriceAlert(p.id, { phone, name: b.data.name?.trim() || undefined, price: p.price, at: new Date().toISOString() });
  return NextResponse.json({ ok: true });
}
