import { NextResponse, type NextRequest } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { chatConfigSchema } from "@/lib/wa-chat-config";
import { adminReply, getChat, getChatConfig, getMessages, liveReady, recentChats, saveChatConfig, validSid } from "@/lib/wa-chat";

export const dynamic = "force-dynamic";

// Admin → WhatsApp → Website chat: settings, recent chats, read and answer a chat.

export async function GET(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const sid = req.nextUrl.searchParams.get("sid");
  if (validSid(sid)) return NextResponse.json({ chat: await getChat(sid), messages: await getMessages(sid) });
  return NextResponse.json({ config: await getChatConfig(), chats: await recentChats(), liveReady: liveReady() });
}

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const b = (await req.json().catch(() => null)) as { config?: unknown; sid?: unknown; text?: unknown } | null;
  if (b?.config) {
    const parsed = chatConfigSchema.safeParse(b.config);
    if (!parsed.success) {
      const i = parsed.error.issues[0];
      return NextResponse.json({ error: `${i.path.join(" › ") || "Input"}: ${i.message}` }, { status: 400 });
    }
    await saveChatConfig(parsed.data);
    return NextResponse.json({ ok: true });
  }
  if (b && validSid(b.sid) && String(b.text ?? "").trim()) {
    const ok = await adminReply(b.sid, String(b.text));
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Chat not found" }, { status: 404 });
  }
  return NextResponse.json({ error: "Nothing to do" }, { status: 400 });
}
