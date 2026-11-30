import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// Incoming WhatsApp messages only reach our webhook when the app is subscribed to the WhatsApp
// Business account. GET: which apps are subscribed. POST: subscribe this app.

const url = () => `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_WABA_ID}/subscribed_apps`;
const auth = () => ({ Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` });

async function call(method: "GET" | "POST") {
  const denied = await adminGuard();
  if (denied) return denied;
  if (!process.env.WHATSAPP_WABA_ID || !process.env.WHATSAPP_TOKEN) return NextResponse.json({ error: "WHATSAPP_WABA_ID / WHATSAPP_TOKEN missing" }, { status: 400 });
  const r = await fetch(url(), { method, headers: auth() });
  const d = await r.json().catch(() => ({}));
  const apps = (d?.data ?? []).map((a: { whatsapp_business_api_data?: { id?: string; name?: string } }) => a.whatsapp_business_api_data ?? a);
  return NextResponse.json({ ok: r.ok, ...(method === "GET" ? { apps } : { result: d }), error: r.ok ? undefined : d?.error?.message }, { status: r.ok ? 200 : 502 });
}

export const GET = () => call("GET");
export const POST = () => call("POST");
