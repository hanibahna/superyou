import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { sendTemplate, log } from "@/lib/whatsapp";

const META = "https://graph.facebook.com/v21.0";

/** Connection check: is the token valid and does it reach the website number? */
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  const id = process.env.WHATSAPP_PHONE_NUMBER_ID, token = process.env.WHATSAPP_TOKEN;
  if (!id || !token) return NextResponse.json({ ok: false, error: "WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_TOKEN missing in Vercel" });
  const r = await fetch(`${META}/${id}?fields=display_phone_number,verified_name,code_verification_status,quality_rating,platform_type,status,name_status`, { headers: { Authorization: `Bearer ${token}` } });
  const d = await r.json().catch(() => ({}));
  return NextResponse.json(r.ok ? { ok: true, number: d } : { ok: false, error: d?.error?.message ?? `Error ${r.status}` });
}

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  // Plain text test: only delivered while the customer has written to us in the last 24 hours (free service message).
  const t = z.object({ to: z.string(), text: z.string().min(1).max(1000) }).safeParse(body);
  if (t.success) {
    const to = t.data.to.replace(/\D/g, "");
    const r = await fetch(`${META}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { body: t.data.text } }),
    });
    const d = await r.json().catch(() => ({}));
    const ok = r.ok;
    await log({ id: d?.messages?.[0]?.id ?? `err-${Date.now().toString(36)}`, to, name: "", template: "", text: t.data.text, kind: "test", at: new Date().toISOString(), status: ok ? "sent" : "failed", ...(ok ? {} : { error: String(d?.error?.error_data?.details || d?.error?.message || r.status).slice(0, 300) }) });
    return NextResponse.json(ok ? { ok, id: d?.messages?.[0]?.id } : { ok, error: d?.error?.error_data?.details || d?.error?.message || `Error ${r.status}` });
  }
  const p = z.object({ to: z.string(), template: z.string(), language: z.string(), params: z.array(z.string()), headerImage: z.string().optional() }).safeParse(body);
  if (!p.success) return NextResponse.json({ error: "Invalid test message" }, { status: 400 });
  const r = await sendTemplate({ ...p.data, kind: "test" });
  return NextResponse.json(r);
}
