import { NextResponse, type NextRequest } from "next/server";
import { MARKET } from "@/lib/market-mode";
import { readSellerToken, SELLER_COOKIE } from "@/lib/market";

// A seller opens the sign-in link SuperYou sent them: the link's token becomes a 30-day cookie.
export async function GET(req: NextRequest) {
  if (!MARKET) return new NextResponse("Not found", { status: 404 });
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const ok = readSellerToken(t);
  const res = NextResponse.redirect(new URL(ok ? "/seller/" : "/seller/?expired=1", req.url));
  if (ok) res.cookies.set(SELLER_COOKIE, t, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SELLER_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
