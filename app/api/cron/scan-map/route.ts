import { NextResponse, type NextRequest } from "next/server";
import { buildStepMap } from "@/lib/scan-map";

// Nightly: classify new or changed skincare products into routine steps for SuperScan (see lib/scan-map.ts).
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  return NextResponse.json(await buildStepMap({ full: req.nextUrl.searchParams.get("full") === "1" }));
}
