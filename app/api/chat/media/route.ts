import { NextResponse, type NextRequest } from "next/server";
import { getMessages, validSid } from "@/lib/wa-chat";

// A photo, sticker, voice note, video or file the team sent into a website chat from WhatsApp.
// Fetched from WhatsApp when the chat shows it (WhatsApp keeps media for 30 days, like our chats).
// Only someone with the chat's private id can see it.
export async function GET(req: NextRequest) {
  const sid = req.nextUrl.searchParams.get("sid");
  const i = Number(req.nextUrl.searchParams.get("i"));
  if (!validSid(sid) || !Number.isInteger(i) || i < 0) return new NextResponse("Not found", { status: 404 });
  const [msg] = await getMessages(sid, i).catch(() => []);
  const media = msg?.media;
  const token = process.env.WHATSAPP_TOKEN;
  if (!media || !token) return new NextResponse("Not found", { status: 404 });
  const meta = (await fetch(`https://graph.facebook.com/v21.0/${media.id}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => r.json()).catch(() => null)) as { url?: string; mime_type?: string } | null;
  if (!meta?.url) return new NextResponse("No longer available", { status: 410 });
  const file = await fetch(meta.url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!file.ok || !file.body) return new NextResponse("No longer available", { status: 410 });
  const type = meta.mime_type || media.mime || "application/octet-stream";
  const headers: Record<string, string> = { "Content-Type": type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" };
  if (media.kind === "document") headers["Content-Disposition"] = `attachment; filename="${(media.name || "file").replace(/[^\w.\- ]/g, "_")}"`;
  return new NextResponse(file.body, { headers });
}
