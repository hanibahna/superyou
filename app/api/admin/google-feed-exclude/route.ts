import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { googleExcluded, updateGoogleExcluded } from "@/lib/google-feed-exclude";

// Admin: products kept out of the Google Shopping feed (SKU or exact feed title).
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  return NextResponse.json({ items: await googleExcluded() }, { headers: { "Cache-Control": "no-store" } });
}

const body = z.object({ add: z.array(z.string().max(300)).max(2000).default([]), remove: z.array(z.string().max(300)).max(2000).default([]) });

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  return NextResponse.json({ count: await updateGoogleExcluded(b.data.add, b.data.remove) });
}
