import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { deleteProducts, getProductsDetailed } from "@/lib/catalog";

// Admin → Products → NeoVitale removals: what the last sync added (to remove again) and what stays excluded.
export async function GET(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const s = await import("@/lib/neo-sync");
  const all = req.nextUrl.searchParams.get("all") === "1";
  const [added, excluded] = await Promise.all([all ? s.allNeo().then((items) => ({ at: null, items })) : s.lastAdded(), s.excludedList()]);
  return NextResponse.json({ added, excluded }, { headers: { "Cache-Control": "no-store" } });
}

const body = z.union([z.object({ remove: z.array(z.string()).min(1).max(5000) }), z.object({ allow: z.array(z.string()).min(1).max(5000) })]);

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const s = await import("@/lib/neo-sync");
  if ("remove" in b.data) {
    const n = await s.excludeDeleted(await getProductsDetailed(b.data.remove));
    await deleteProducts(b.data.remove);
    return NextResponse.json({ removed: b.data.remove.length, excluded: n });
  }
  await s.unexclude(b.data.allow);
  return NextResponse.json({ allowed: b.data.allow.length });
}
