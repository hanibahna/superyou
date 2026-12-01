import { NextResponse, type NextRequest } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { createAuthTemplate, stats, upToPct } from "@/lib/waprice";
import { db } from "@/lib/db";

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  return NextResponse.json({ ...(await stats()), upTo: await upToPct().catch(() => 0) });
}

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const { action } = (await req.json().catch(() => ({}))) as { action?: string };
  try {
    if (action === "template") return NextResponse.json({ ok: true, ...(await createAuthTemplate()) });
    if (action === "refresh") { await db.cmd(["DEL", "wap:upto"]); return NextResponse.json({ ok: true, upTo: await upToPct() }); }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
