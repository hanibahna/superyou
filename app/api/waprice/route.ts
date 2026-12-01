import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { requestSent, startOffer, upToPct, verifyOffer, waPriceConfig } from "@/lib/waprice";

// WhatsApp price pop-up: the headline %, sign-up (code to WhatsApp), code check, and "has WhatsApp answered yet?".
export async function GET(req: NextRequest) {
  const rid = req.nextUrl.searchParams.get("rid");
  if (rid) return NextResponse.json({ sent: /^[A-Z0-9]{6}$/i.test(rid) ? await requestSent(rid) : false });
  const cfg = await waPriceConfig();
  if (!cfg.enabled) return NextResponse.json({ enabled: false });
  return NextResponse.json({ enabled: true, upTo: await upToPct().catch(() => 0), validDays: cfg.validDays }, { headers: { "Cache-Control": "public, s-maxage=300" } });
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), name: z.string().trim().min(2).max(80), email: z.string().trim().email().max(200), phone: z.string().trim().min(7).max(25), consent: z.boolean().default(false) }),
  z.object({ action: z.literal("verify"), code: z.string().trim().min(4).max(20) }),
]);

export async function POST(req: NextRequest) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) {
    const f = p.error.issues[0]?.path.at(-1);
    return NextResponse.json({ error: f === "email" ? "Please enter a valid email" : f === "name" ? "Please enter your name" : f === "phone" ? "Please enter your WhatsApp number" : "Please fill in every field" }, { status: 400 });
  }
  if (p.data.action === "start") {
    const tooMany = await limited(req, "waprice", 12);
    if (tooMany) return tooMany;
    const r = await startOffer(p.data);
    return NextResponse.json(r, { status: "error" in r ? 400 : 200 });
  }
  const tooMany = await limited(req, "waprice-verify", 30);
  if (tooMany) return tooMany;
  const r = await verifyOffer(p.data.code.toUpperCase().replace(/\s/g, ""));
  return NextResponse.json(r, { status: "error" in r ? 400 : 200 });
}
