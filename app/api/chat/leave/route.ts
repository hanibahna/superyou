import { NextResponse, type NextRequest } from "next/server";
import { limited } from "@/lib/ratelimit";
import { shopperLeft, validSid } from "@/lib/wa-chat";

// The shopper closed the chat box, left the page or the browser (navigator.sendBeacon): the team is told
// at once to continue on its own WhatsApp (only when their last message is still unanswered, once per message).
export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "chatleave", 30);
  if (tooMany) return tooMany;
  const sid = req.nextUrl.searchParams.get("sid");
  if (!validSid(sid)) return NextResponse.json({ ok: false });
  const told = await shopperLeft(sid).catch((e) => (console.error("[chat leave]", e), false));
  return NextResponse.json({ ok: true, told });
}
