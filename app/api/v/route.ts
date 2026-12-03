import { NextResponse, after, type NextRequest } from "next/server";
import { kickPriceCheck } from "@/lib/price-match-kick";
import { ADMIN_COOKIE } from "@/lib/admin-session";
import { isBot, ping, type Ping } from "@/lib/visitors";

// Visitor heartbeat from the shop (Admin → Visitors). Staff signed in to the admin aren't counted.
export async function POST(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua) || req.cookies.get(ADMIN_COOKIE)?.value) return new NextResponse(null, { status: 204 });
  let p: Ping;
  try { p = JSON.parse(await req.text()); } catch { return new NextResponse(null, { status: 204 }); }
  if (!p || typeof p.vid !== "string" || typeof p.path !== "string") return new NextResponse(null, { status: 204 });
  await ping(p, { ua, country: req.headers.get("x-vercel-ip-country"), city: req.headers.get("x-vercel-ip-city") }).catch((e) => console.error("[visitors]", e));
  // Visitors keep the site busy all day: use that to restart a price check that got stuck.
  const origin = new URL(req.url).origin;
  after(() => kickPriceCheck(origin).catch(() => {}));
  return new NextResponse(null, { status: 204 });
}
export const GET = () => NextResponse.json({ ok: true });
