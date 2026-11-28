import { NextResponse, type NextRequest } from "next/server";
import { emailPricingCheck } from "@/lib/pricing-email";

// Weekly pricing check by email (Vercel Cron, Monday morning Beirut time, see vercel.json):
// discount rules, products capped at the minimum margin, brands without a cost.
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  await emailPricingCheck();
  return NextResponse.json({ ok: true });
}
