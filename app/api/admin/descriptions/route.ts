import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { candidates } = await import("@/lib/describe");
  const limit = Math.min(20000, Math.max(1, Number(req.nextUrl.searchParams.get("limit")) || 200));
  const sp = req.nextUrl.searchParams;
  return NextResponse.json({ items: await candidates(limit, { emptyOnly: sp.get("mode") === "empty", grouped: sp.get("grouped") === "1", inStock: sp.get("stock") === "1", fresh: sp.get("fresh") === "1", neo: sp.get("src") === "neo" }) }, { headers: { "Cache-Control": "no-store" } });
}

const body = z.union([
  z.object({ write: z.array(z.string()).min(1).max(10), shared: z.boolean().optional() }),
  z.object({ approve: z.array(z.object({ id: z.string(), ids: z.array(z.string()).max(200).optional(), description: z.string().min(20).max(4000), howToUse: z.string().max(1000) })).min(1).max(1000) }),
  z.object({ discard: z.array(z.string()).min(1).max(200) }),
  z.object({ save: z.array(z.object({ id: z.string(), description: z.string().min(20).max(4000), howToUse: z.string().max(1000) })).min(1).max(200) }),
]);

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const d = await import("@/lib/describe");
  try {
    if ("write" in b.data) return NextResponse.json({ written: await d.writeDrafts(b.data.write, !!b.data.shared) });
    if ("approve" in b.data) return NextResponse.json({ approved: await d.approve(b.data.approve) });
    if ("save" in b.data) return NextResponse.json({ saved: await d.saveDrafts(b.data.save) });
    await d.discard(b.data.discard);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
