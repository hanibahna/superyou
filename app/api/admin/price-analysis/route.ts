import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Admin price analysis: every product with each listed shop's price. Internal only. */
export async function GET(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const days = Math.min(14, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 2));
  const { comparisonData } = await import("@/lib/price-report");
  return NextResponse.json(await comparisonData(days), { headers: { "Cache-Control": "no-store" } });
}
