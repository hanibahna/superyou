import { NextResponse, type NextRequest } from "next/server";
import { limited } from "@/lib/ratelimit";
import { getChatConfig, getMessages, getTicks, liveReady, markSeen, validSid, visitorMessage } from "@/lib/wa-chat";
import { chatPhoneOk } from "@/lib/wa-chat-config";

export const dynamic = "force-dynamic";

// Website live chat: GET new messages for a chat, POST a shopper's message.

export async function GET(req: NextRequest) {
  const sid = req.nextUrl.searchParams.get("sid");
  const after = Math.max(0, Number(req.nextUrl.searchParams.get("after")) || 0);
  if (!validSid(sid)) return NextResponse.json({ messages: [] });
  await markSeen(sid);
  const [messages, ticks] = await Promise.all([getMessages(sid, after), getTicks(sid)]);
  return NextResponse.json({ messages, ticks }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "chat", 60);
  if (tooMany) return tooMany;
  const b = (await req.json().catch(() => null)) as { sid?: unknown; name?: unknown; phone?: unknown; consent?: unknown; text?: unknown; page?: unknown } | null;
  if (!b || !validSid(b.sid)) return NextResponse.json({ error: "Please reload the page and try again." }, { status: 400 });
  const text = String(b.text ?? "").trim();
  if (!text) return NextResponse.json({ error: "Type a message first." }, { status: 400 });
  if (!String(b.name ?? "").trim()) return NextResponse.json({ error: "Please add your name." }, { status: 400 });
  if (!chatPhoneOk(String(b.phone ?? ""))) return NextResponse.json({ error: "Please add your WhatsApp number, so we can reply there if you leave the page." }, { status: 400 });
  const cfg = await getChatConfig();
  if (cfg.mode !== "live" || !liveReady()) return NextResponse.json({ error: "Chat is closed right now. Please message us on WhatsApp." }, { status: 503 });
  await visitorMessage(b.sid, { name: String(b.name ?? ""), phone: String(b.phone ?? ""), consent: b.consent === true, text, page: String(b.page ?? "") });
  return NextResponse.json({ ok: true });
}
