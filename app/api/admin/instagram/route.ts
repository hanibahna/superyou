import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { igAccount, igPostCarousel, igPostImage, igPostReel, igPostStory, igStories } from "@/lib/instagram";

export const maxDuration = 300;

// Admin → post to Instagram. GET = is it connected (and as whom); POST = publish pictures in order.
export async function GET(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  if (req.nextUrl.searchParams.has("stories")) {
    try { return NextResponse.json({ stories: await igStories() }); }
    catch (e) { return NextResponse.json({ stories: null, error: (e as Error).message }); }
  }
  try { return NextResponse.json({ account: await igAccount() }); }
  catch (e) { return NextResponse.json({ account: null, error: (e as Error).message }); }
}

const body = z.object({ posts: z.array(z.object({ image: z.string().url().optional(), video: z.string().url().optional(), cover: z.string().url().optional(), caption: z.string().max(2200) }).refine((x) => !!x.image !== !!x.video, "Give an image or a video")).min(1).max(10) });

const carouselBody = z.object({ carousel: z.object({ images: z.array(z.string().url()).min(2).max(10), caption: z.string().max(2200) }) });

const storyBody = z.object({ story: z.object({ url: z.string().url(), kind: z.enum(["image", "video"]) }) });

export async function POST(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const raw = await req.json().catch(() => null);
  // A carousel: { carousel: { images: [..], caption } }
  const ca = carouselBody.safeParse(raw);
  if (ca.success) {
    try { return NextResponse.json({ done: [{ media: ca.data.carousel.images[0], ...(await igPostCarousel(ca.data.carousel.images, ca.data.carousel.caption)) }] }); }
    catch (e) { return NextResponse.json({ done: [{ media: ca.data.carousel.images[0], error: (e as Error).message }] }); }
  }
  // A Story: { story: { url, kind } }
  const st = storyBody.safeParse(raw);
  if (st.success) {
    try { return NextResponse.json({ done: [{ media: st.data.story.url, ...(await igPostStory(st.data.story.url, st.data.story.kind)) }] }); }
    catch (e) { return NextResponse.json({ done: [{ media: st.data.story.url, error: (e as Error).message }] }); }
  }
  const p = body.safeParse(raw);
  if (!p.success) return NextResponse.json({ error: "Send posts: [{ image or video, caption }]" }, { status: 400 });
  const done: { media: string; id?: string; link?: string; error?: string }[] = [];
  for (const x of p.data.posts) {
    const media = (x.video ?? x.image)!;
    try { done.push({ media, ...(x.video ? await igPostReel(x.video, x.caption, x.cover) : await igPostImage(media, x.caption)) }); }
    catch (e) { done.push({ media, error: (e as Error).message }); break; } // stop at the first failure so the order stays right
  }
  return NextResponse.json({ done });
}
