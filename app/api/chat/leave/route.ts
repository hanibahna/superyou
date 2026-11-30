import { after, NextResponse, type NextRequest } from "next/server";
import { limited } from "@/lib/ratelimit";
import { shopperLeft, validSid } from "@/lib/wa-chat";

export const maxDuration = 120;

// The chat page was closed or hidden (navigator.sendBeacon). Wait a minute: if the shopper hasn't come
// back (the open page polls every few seconds), the team is told to continue on its own WhatsApp.
export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "chatleave", 30);
  if (tooMany) return tooMany;
  const sid = req.nextUrl.searchParams.get("sid");
  if (!validSid(sid)) return NextResponse.json({ ok: false });
  after(async () => {
    await new Promise((r) => setTimeout(r, 65_000));
    await shopperLeft(sid).catch((e) => console.error("[chat leave]", e));
  });
  return NextResponse.json({ ok: true });
}
