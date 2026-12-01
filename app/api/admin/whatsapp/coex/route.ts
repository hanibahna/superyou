import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { COEX_APP_ID, COEX_CONFIG_ID, coexPageUrl, coexStatus, finishCoex } from "@/lib/wa-coex";

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  return NextResponse.json({ appId: COEX_APP_ID, configId: COEX_CONFIG_ID, secret: !!(process.env.META_APP_SECRET || process.env.WHATSAPP_APP_SECRET), state: await coexStatus(), pageUrl: coexPageUrl(), current: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "" });
}

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const p = z.object({ code: z.string().min(10).max(2000), wabaId: z.string().regex(/^\d{5,30}$/).optional(), phoneId: z.string().regex(/^\d{5,30}$/).optional(), page: z.boolean().optional() }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Meta didn't return the account details. Try again." }, { status: 400 });
  return NextResponse.json({ ok: true, state: await finishCoex(p.data) });
}
