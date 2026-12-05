import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { fbDelete, fbPost, fbPostPhotos, fbStatus, fbStories } from "@/lib/facebook";

export const maxDuration = 300;

// Admin → post to the Facebook Page. GET = can we post (and as which Page); POST = publish one video.
export async function GET(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  if (req.nextUrl.searchParams.get("stories")) {
    try { return NextResponse.json({ ok: true, stories: await fbStories() }); }
    catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }); }
  }
  return NextResponse.json(await fbStatus());
}

const body = z.object({ kind: z.enum(["story", "reel", "video"]), url: z.string().url(), text: z.string().max(5000).optional() });

export async function POST(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const raw = await req.json().catch(() => null);
  // Photos: { photos: [urls], text }
  const ph = z.object({ photos: z.array(z.string().url()).min(1).max(20), text: z.string().max(5000).optional() }).safeParse(raw);
  if (ph.success) {
    try { return NextResponse.json({ ok: true, ...(await fbPostPhotos(ph.data.photos, ph.data.text)) }); }
    catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }); }
  }
  const p = body.safeParse(raw);
  if (!p.success) return NextResponse.json({ error: "Send { kind: story|reel|video, url, text? }" }, { status: 400 });
  try { return NextResponse.json({ ok: true, ...(await fbPost(p.data.kind, p.data.url, p.data.text)) }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }); }
}

// DELETE ?id=… removes one of our own Page videos, Reels or Stories (admin only).
export async function DELETE(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  try { return NextResponse.json({ ok: true, ...(await fbDelete(id)) }); }
  catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }); }
}
