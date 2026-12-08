import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { board, checkVerify, finishTry, pickPrize, rename, sessionPlayer, startTry, startVerify } from "@/lib/xmas-contest";

// Daily bell contest: scoreboard, joining with a WhatsApp code, starting and finishing a try, picking the prize.
const COOKIE = "xc";
const noStore = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const p = await sessionPlayer(req.cookies.get(COOKIE)?.value);
  return NextResponse.json(await board(p), { headers: noStore });
}

const body = z.union([
  z.object({ join: z.object({ name: z.string().max(40), phone: z.string().min(6).max(24).optional(), email: z.string().min(5).max(200).optional(), consent: z.boolean(), remind: z.boolean().optional() }).refine((j) => !!j.phone !== !!j.email, "Send a phone or an email") }),
  z.object({ verify: z.object({ rid: z.string().length(6), code: z.string().min(4).max(8) }) }),
  z.object({ start: z.literal(true) }),
  z.object({ finish: z.object({ id: z.string().min(8).max(20), rung: z.number().int().min(0).max(500), total: z.number().int().min(0).max(500), taps: z.array(z.number().min(0).max(3600)).max(500) }) }),
  z.object({ pick: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), href: z.string().max(200), contact: z.string().max(24).optional() }) }),
  z.object({ rename: z.string().max(40) }),
  z.object({ leave: z.literal(true) }),
]);

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const b = parsed.data;
  const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

  if ("join" in b) {
    const stop = await limited(req, "xc-join", 6);
    if (stop) return stop;
    const r = await startVerify(b.join);
    return "error" in r ? bad(String(r.error)) : NextResponse.json(r, { headers: noStore });
  }
  if ("verify" in b) {
    const stop = await limited(req, "xc-verify", 20);
    if (stop) return stop;
    const r = await checkVerify(b.verify.rid, b.verify.code);
    if ("error" in r) return bad(String(r.error));
    const res = NextResponse.json({ ok: true, name: r.player.name }, { headers: noStore });
    res.cookies.set(COOKIE, r.token, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 30 * 86400 });
    return res;
  }
  if ("leave" in b) {
    const res = NextResponse.json({ ok: true }, { headers: noStore });
    res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  }

  const p = await sessionPlayer(req.cookies.get(COOKIE)?.value);
  if (!p) return bad("Join with your WhatsApp number first", 401);
  if ("start" in b) {
    const stop = await limited(req, "xc-start", 30);
    if (stop) return stop;
    const r = await startTry(p);
    return "error" in r ? bad(String(r.error)) : NextResponse.json(r, { headers: noStore });
  }
  if ("finish" in b) {
    const r = await finishTry(p, b.finish);
    return "error" in r ? bad(String(r.error)) : NextResponse.json(r, { headers: noStore });
  }
  if ("pick" in b) {
    const r = await pickPrize(p, b.pick.day, b.pick.href, b.pick.contact);
    return "error" in r ? bad(String(r.error)) : NextResponse.json(r, { headers: noStore });
  }
  const r = await rename(p, b.rename);
  return "error" in r ? bad(String(r.error)) : NextResponse.json(r, { headers: noStore });
}
