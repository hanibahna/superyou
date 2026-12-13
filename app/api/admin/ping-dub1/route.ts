import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";

// Temporary: database round-trip time from the dub1 region (to choose where the site's server should run).
export const dynamic = "force-dynamic";
export const preferredRegion = ["dub1"];

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  const { db } = await import("@/lib/db");
  const times: number[] = [];
  for (let i = 0; i < 5; i++) { const s = performance.now(); await db.cmd(["PING"]); times.push(Math.round(performance.now() - s)); }
  return NextResponse.json({ region: process.env.VERCEL_REGION, times }, { headers: { "Cache-Control": "no-store" } });
}
