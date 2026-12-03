import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";

// Admin → Ad maker → "Send to Ads Manager". GET: connection status. POST: creates one PAUSED ad.
export const maxDuration = 120;

export async function GET() {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const { adsStatus } = await import("@/lib/meta-ads");
  return NextResponse.json(await adsStatus().catch((e) => ({ error: (e as Error).message })));
}

export async function POST(req: Request) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const b = (await req.json().catch(() => null)) as import("@/lib/meta-ads").NewAd | null;
  if (!b) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    const { createPausedAd } = await import("@/lib/meta-ads");
    const r = await createPausedAd({ ...b, dailyUsd: Number(b.dailyUsd), days: Number(b.days) });
    console.log("[meta-ads] created paused ad", r.ad);
    return NextResponse.json(r);
  } catch (e) {
    console.error("[meta-ads]", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
