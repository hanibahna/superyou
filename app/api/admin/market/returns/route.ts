import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard, currentAdmin } from "@/lib/admin-auth";
import { MARKET } from "@/lib/market-mode";
import { decideReturn, returnPhoto } from "@/lib/market-returns";

// Admin → Marketplace → Returns: approve, collected, reject, refund. GET ?photo=<id> shows the customer's photo.
export async function GET(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const no = await adminGuard("orders");
  if (no) return no;
  const m = (await returnPhoto(req.nextUrl.searchParams.get("photo") ?? ""))?.match(/^data:([^;]+);base64,(.*)$/);
  if (!m) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(Buffer.from(m[2], "base64"), { headers: { "Content-Type": m[1], "Cache-Control": "private, no-store" } });
}

const schema = z.object({ id: z.string().max(60), action: z.enum(["approve", "collected", "reject", "refund"]), amount: z.number().min(0).max(10000).optional(), liable: z.enum(["customer", "seller", "superyou"]).optional(), note: z.string().max(300).optional(), restock: z.boolean().optional() });

export async function POST(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const no = await adminGuard("orders");
  if (no) return no;
  const b = schema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please check the values" }, { status: 400 });
  try {
    const { id, ...d } = b.data;
    const r = await decideReturn(id, d, (await currentAdmin())?.name ?? "admin");
    return NextResponse.json({ ok: true, request: r });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
