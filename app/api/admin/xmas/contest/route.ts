import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { contestAdmin } from "@/lib/xmas-contest";

// Admin: the bell contest's days, top 10s, winners (with their WhatsApp number) and the prize each picked.
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  return NextResponse.json(await contestAdmin(), { headers: { "Cache-Control": "no-store" } });
}
