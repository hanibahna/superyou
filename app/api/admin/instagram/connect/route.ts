import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { adminGuard } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { IG_APP_ID, IG_CONFIG_ID, igRedirect } from "@/lib/instagram";
import { ADS_CONFIG_ID } from "@/lib/meta-ads";

// Connect Instagram: sends the signed-in admin to Meta's login (the app's Unified-login configuration).
// Meta sends them back to /callback with a code, which the server swaps for the token: nobody copies a token.
// ?for=ads uses the ads configuration (ads_management) and keeps that token for Ads Manager.
export async function GET(req: Request) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const ads = new URL(req.url).searchParams.get("for") === "ads";
  const config = ads ? ADS_CONFIG_ID() : IG_CONFIG_ID;
  if (!config) return NextResponse.redirect(new URL("/admin/marketing/ads/?ig=no-config", "https://www.superyoulb.com"));
  const state = randomBytes(16).toString("hex");
  await db.cmd(["SET", `ig:state:${state}`, ads ? "ads" : "1", "EX", 900]);
  const u = new URL("https://www.facebook.com/dialog/oauth");
  u.search = new URLSearchParams({ client_id: IG_APP_ID, config_id: config, redirect_uri: igRedirect(), response_type: "code", override_default_response_type: "true", state }).toString();
  return NextResponse.redirect(u.toString());
}
