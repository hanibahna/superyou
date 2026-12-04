import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { normPhone } from "@/lib/wa";
import { isSpot } from "@/lib/xmas";
import { huntCheck, huntFind, huntFound, huntSend, xmasPublic } from "@/lib/xmas-store";

// Christmas gift hunt: which gifts this browser has found, finding one, and unwrapping the code at the end.
const COOKIE = "xh";

export async function GET(req: NextRequest) {
  const vid = req.cookies.get(COOKIE)?.value ?? "";
  return NextResponse.json({ found: await huntFound(vid) }, { headers: { "Cache-Control": "no-store" } });
}

const body = z.union([z.object({ spot: z.string().max(20) }), z.object({ phone: z.string().min(6).max(24), name: z.string().max(60).optional() }), z.object({ check: z.string().min(6).max(20) })]);

export async function POST(req: NextRequest) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const x = await xmasPublic();
  if (!x.hunt) return NextResponse.json({ error: "The gift hunt has ended" }, { status: 410 });
  let vid = req.cookies.get(COOKIE)?.value ?? "";
  const fresh = !/^[a-z0-9]{16}$/.test(vid);
  if (fresh) vid = randomBytes(12).toString("base64url").replace(/[^a-z0-9]/gi, "").toLowerCase().padEnd(16, "x").slice(0, 16);
  let res: NextResponse;
  if ("spot" in p.data) {
    const stop = await limited(req, "xh-find", 80);
    if (stop) return stop;
    if (!isSpot(p.data.spot)) return NextResponse.json({ error: "Unknown gift" }, { status: 400 });
    res = NextResponse.json({ found: await huntFind(vid, p.data.spot) });
  } else if ("check" in p.data) {
    // The code from WhatsApp, typed on the hunt card.
    const stop = await limited(req, "xh-check", 20);
    if (stop) return stop;
    const r = await huntCheck(vid, p.data.check);
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
    res = NextResponse.json({ code: r.voucher.code, percent: r.voucher.percent, minSubtotal: r.voucher.minSubtotal, expires: r.voucher.expires });
  } else {
    const stop = await limited(req, "xh-claim", 8);
    if (stop) return stop;
    const phone = normPhone(p.data.phone);
    if (!phone || phone.length < 10) return NextResponse.json({ error: "Please enter a valid WhatsApp number" }, { status: 400 });
    // The code is never shown here: it goes to that WhatsApp number only.
    const r = await huntSend(vid, phone);
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
    res = NextResponse.json(r);
  }
  if (fresh) res.cookies.set(COOKIE, vid, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 864e2 });
  return res;
}
