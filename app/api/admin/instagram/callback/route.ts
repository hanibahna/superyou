import { NextResponse, type NextRequest } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { igSaveToken, IG_APP_ID, igRedirect } from "@/lib/instagram";
import { adsSaveToken } from "@/lib/meta-ads";

// Meta's login comes back here: swap the code for the token with the app secret (server-side) and keep it.
export async function GET(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const back = (q: string) => NextResponse.redirect(new URL(`/admin/marketing/ads/?ig=${q}`, "https://www.superyoulb.com"));
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const kind = /^[a-f0-9]{32}$/.test(state) ? await db.cmd<string | null>(["GET", `ig:state:${state}`]) : null;
  if (!code || !kind) return back("cancelled");
  await db.cmd(["DEL", `ig:state:${state}`]);
  const secret = [process.env.WHATSAPP_APP_SECRET, process.env.META_APP_SECRET].map((v) => v?.trim()).find((v) => v && /^[a-f0-9]{32}$/i.test(v));
  if (!secret) return back("no-secret");
  const r = await fetch(`https://graph.facebook.com/v21.0/oauth/access_token?${new URLSearchParams({ client_id: IG_APP_ID, client_secret: secret, redirect_uri: igRedirect(), code })}`, { cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; error?: { message?: string } };
  if (!j.access_token) { console.error("[instagram connect]", j.error?.message); return back("failed"); }
  if (kind === "ads") { await adsSaveToken(j.access_token); return back("ads-connected"); }
  if (kind === "page") {
    // Swap for a long-lived user token: Page tokens taken from it do not expire.
    const ll = (await fetch(`https://graph.facebook.com/v21.0/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: IG_APP_ID, client_secret: secret, fb_exchange_token: j.access_token })}`, { cache: "no-store" })
      .then((x) => x.json()).catch(() => ({}))) as { access_token?: string };
    await db.cmd(["SET", "meta:page:token", JSON.stringify({ token: ll.access_token ?? j.access_token, at: Date.now() })]);
    return back("page-connected");
  }
  await igSaveToken(j.access_token);
  return back("connected");
}
