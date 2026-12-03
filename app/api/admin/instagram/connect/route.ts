import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { adminGuard } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { IG_APP_ID, IG_CONFIG_ID, igRedirect } from "@/lib/instagram";

// Connect Instagram: sends the signed-in admin to Meta's login (the app's Unified-login configuration).
// Meta sends them back to /callback with a code, which the server swaps for the token: nobody copies a token.
export async function GET() {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const state = randomBytes(16).toString("hex");
  await db.cmd(["SET", `ig:state:${state}`, "1", "EX", 900]);
  const u = new URL("https://www.facebook.com/dialog/oauth");
  u.search = new URLSearchParams({ client_id: IG_APP_ID, config_id: IG_CONFIG_ID, redirect_uri: igRedirect(), response_type: "code", override_default_response_type: "true", state }).toString();
  return NextResponse.redirect(u.toString());
}
