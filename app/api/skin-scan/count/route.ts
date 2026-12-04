import { NextResponse } from "next/server";

// Public: how many SuperScans so far (shown once the number set in Admin → Growth is reached),
// and whether the free-samples offer is on.
export async function GET() {
  const [{ scanTotal }, { getGrowth }] = await Promise.all([import("@/lib/scan-stats"), import("@/lib/growth-store")]);
  const [total, g] = await Promise.all([scanTotal(), getGrowth()]);
  const min = g.skinScan.showCount ?? 100;
  return NextResponse.json({ count: min > 0 && total >= min ? total : null, samples: g.skinScan.samples !== false }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
