import { NextResponse, type NextRequest } from "next/server";
import { MARKET } from "@/lib/market-mode";
import { checkAccount, readSellerToken, SELLER_COOKIE, sellerToken } from "@/lib/market";
import { limited } from "@/lib/ratelimit";

// A seller opens the sign-in link SuperYou sent them: the link's token becomes a 30-day cookie.
export async function GET(req: NextRequest) {
  if (!MARKET) return new NextResponse("Not found", { status: 404 });
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const ok = readSellerToken(t);
  const res = NextResponse.redirect(new URL(ok ? "/seller/" : "/seller/?expired=1", req.url));
  if (ok) res.cookies.set(SELLER_COOKIE, t, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return res;
}

// Email and password sign-in (Seller Central).
export async function POST(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const tooMany = await limited(req, "sellerlogin", 20);
  if (tooMany) return tooMany;
  const b = (await req.json().catch(() => null)) as { email?: string; password?: string } | null;
  const id = b?.email && b?.password ? await checkAccount(String(b.email).slice(0, 160), String(b.password).slice(0, 200)) : null;
  if (!id) return NextResponse.json({ error: "Email or password is not right." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SELLER_COOKIE, sellerToken(id), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SELLER_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
