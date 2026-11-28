import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { adminGuard } from "@/lib/admin-auth";
import { authUrl, tiktokConfigured } from "@/lib/tiktok";

// Sends the admin to TikTok to sign in and approve reading the account's videos.
export async function GET() {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  if (!tiktokConfigured()) return NextResponse.json({ error: "Add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in Vercel first" }, { status: 400 });
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authUrl(state));
  res.cookies.set("tt_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
