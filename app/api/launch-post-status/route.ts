import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Public, read-only: whether the website launch post went out (its public links only; no error details).
export const dynamic = "force-dynamic";
export async function GET() {
  const raw = (await db.cmd(["HGETALL", "launch30:posted"])) as string[] | null;
  const s: Record<string, string> = {};
  for (let i = 0; raw && i < raw.length; i += 2) s[raw[i]] = raw[i + 1];
  let ig: { link?: string } | null = null;
  try { ig = s.ig ? JSON.parse(s.ig) : null; } catch { ig = { link: undefined }; }
  let last: Record<string, unknown> = {};
  try { last = s.lastRun ? JSON.parse(s.lastRun) : {}; } catch { /* ignore */ }
  return NextResponse.json({
    ran: !!s.lastRun, at: last.at ?? null,
    instagram: ig ? { posted: true, link: ig.link ?? null } : { posted: false, failed: "igError" in last },
    facebook: s.fb ? { posted: true, link: `https://www.facebook.com/${s.fb}` } : { posted: false, failed: "fbError" in last },
  }, { headers: { "Cache-Control": "no-store" } });
}
