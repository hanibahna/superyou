import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { igAccount, igPostImage } from "@/lib/instagram";

export const maxDuration = 300;

// Admin → post to Instagram. GET = is it connected (and as whom); POST = publish pictures in order.
export async function GET() {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  try { return NextResponse.json({ account: await igAccount() }); }
  catch (e) { return NextResponse.json({ account: null, error: (e as Error).message }); }
}

const body = z.object({ posts: z.array(z.object({ image: z.string().url(), caption: z.string().max(2200) })).min(1).max(10) });

export async function POST(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Send posts: [{ image, caption }]" }, { status: 400 });
  const done: { image: string; id?: string; link?: string; error?: string }[] = [];
  for (const x of p.data.posts) {
    try { done.push({ image: x.image, ...(await igPostImage(x.image, x.caption)) }); }
    catch (e) { done.push({ image: x.image, error: (e as Error).message }); break; } // stop at the first failure so the order stays right
  }
  return NextResponse.json({ done });
}
