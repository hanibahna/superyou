import { NextResponse, type NextRequest } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { online, stats } from "@/lib/visitors";
import { getChat } from "@/lib/wa-chat";

export async function GET(req: NextRequest) {
  const denied = await adminGuard("sales");
  if (denied) return denied;
  const days = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 7));
  const [now, s] = await Promise.all([online(), req.nextUrl.searchParams.get("live") ? null : stats(days)]);
  // Website-chat code for anyone online who used the chat, so the team can find the conversation.
  const live = await Promise.all(now.map(async (v) => ({ ...v, chat: undefined, chatCode: v.chat ? (await getChat(v.chat).catch(() => null))?.code : undefined })));
  return NextResponse.json({ live, stats: s, at: new Date().toISOString() });
}
