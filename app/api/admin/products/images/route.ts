import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { getProductsDetailed, saveProducts } from "@/lib/catalog";

// Replace one product's photos (e.g. after cleaning a picture), keeping everything else as it is.
const body = z.object({ id: z.string().min(1).max(80), images: z.array(z.string().url().max(600)).min(1).max(30) });

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Send { id, images: [url, …] }" }, { status: 400 });
  const [prod] = await getProductsDetailed([p.data.id]);
  if (!prod) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  await saveProducts([{ ...prod, images: p.data.images }]);
  return NextResponse.json({ ok: true, before: prod.images, after: p.data.images });
}
