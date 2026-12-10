import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { postInput, slideSchema, slideUrl, type Published, type StudioPost } from "@/lib/studio";
import { deletePost, getPost, listPosts, savePost, setPublished } from "@/lib/studio-store";
import { renderSlide } from "@/lib/studio-render";

export const maxDuration = 300;

// Admin → Marketing → Post studio. GET: saved posts. POST: save, preview a slide, publish, update or remove.
export async function GET() {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  return NextResponse.json({ posts: await listPosts() }, { headers: { "Cache-Control": "no-store" } });
}

const preview = z.object({ preview: z.object({ format: z.enum(["feed", "story", "square"]), theme: z.enum(["christmas", "everyday"]), slide: slideSchema, n: z.number().int().min(1).max(10), of: z.number().int().min(1).max(10) }) });
const publish = z.object({ publish: z.object({ id: z.string(), to: z.enum(["ig", "fb"]) }) });
const caption = z.object({ caption: z.object({ id: z.string() }) });
const unpublish = z.object({ unpublish: z.object({ id: z.string(), from: z.enum(["ig", "fb"]) }) });
const remove = z.object({ remove: z.object({ id: z.string() }) });

const now = () => new Date().toISOString();

async function post(p: StudioPost, to: "ig" | "fb") {
  const urls = p.slides.map((_, i) => slideUrl(p, i + 1));
  if (to === "ig") {
    const ig = await import("@/lib/instagram");
    if (p.format === "story") {
      const out: Published[] = [];
      for (const u of urls) out.push({ ...(await ig.igPostStory(u, "image")), at: now(), version: p.version });
      return setPublished(p.id, { igStory: out });
    }
    const r = urls.length === 1 ? await ig.igPostImage(urls[0], p.caption) : await ig.igPostCarousel(urls, p.caption);
    return setPublished(p.id, { ig: { ...r, at: now(), version: p.version } });
  }
  const fb = await import("@/lib/facebook");
  if (p.format === "story") {
    const out: Published[] = [];
    for (const u of urls) out.push({ ...(await fb.fbPhotoStory(u)), at: now(), version: p.version });
    return setPublished(p.id, { fbStory: out });
  }
  const r = await fb.fbPostPhotos(urls, p.caption);
  return setPublished(p.id, { fb: { id: r.id, link: `https://www.facebook.com/${r.id}`, at: now(), version: p.version } });
}

export async function POST(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const raw = await req.json().catch(() => null);
  try {
    const pv = preview.safeParse(raw);
    if (pv.success) {
      const jpg = await renderSlide(pv.data.preview);
      return new NextResponse(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
    }
    // Rebuild an uploaded graphic as SuperYou pages (message rewritten, our layouts).
    const rb = z.object({ rebuild: z.object({ image: z.string().url().startsWith("https://").optional(), images: z.array(z.string().url().startsWith("https://")).min(1).max(10).optional(), usePhoto: z.boolean().optional(), format: z.enum(["feed", "story", "square"]), product: z.string().max(160).optional(), pages: z.number().int().min(1).max(10).optional() }) }).safeParse(raw);
    if (rb.success) {
      const { rebuildFromImage } = await import("@/lib/studio-rebuild");
      const imgs = rb.data.rebuild.images ?? (rb.data.rebuild.image ? [rb.data.rebuild.image] : []);
      if (!imgs.length) return NextResponse.json({ error: "No picture" }, { status: 400 });
      return NextResponse.json(await rebuildFromImage(imgs, rb.data.rebuild));
    }
    const rv = z.object({ revise: z.object({ slides: z.array(slideSchema).min(1).max(10), caption: z.string().max(2200), format: z.enum(["feed", "story", "square"]), request: z.string().min(2).max(2000) }) }).safeParse(raw);
    if (rv.success) {
      const { revisePost } = await import("@/lib/studio-rebuild");
      return NextResponse.json(await revisePost(rv.data.revise as Parameters<typeof revisePost>[0]));
    }
    const sg = z.object({ suggest: z.object({ searches: z.array(z.string().min(2).max(60)).min(1).max(6) }) }).safeParse(raw);
    if (sg.success) {
      const { suggestProducts } = await import("@/lib/studio-rebuild");
      return NextResponse.json({ suggestions: await suggestProducts(sg.data.suggest.searches, 16) });
    }
    const sv = z.object({ save: postInput }).safeParse(raw);
    if (sv.success) return NextResponse.json({ post: await savePost(sv.data.save) });
    const pb = publish.safeParse(raw);
    if (pb.success) {
      const p = await getPost(pb.data.publish.id);
      if (!p) return NextResponse.json({ error: "Post not found" }, { status: 404 });
      return NextResponse.json({ post: await post(p, pb.data.publish.to) });
    }
    const cp = caption.safeParse(raw);
    if (cp.success) {
      const p = await getPost(cp.data.caption.id);
      if (!p?.published.fb) return NextResponse.json({ error: "Not on Facebook yet" }, { status: 400 });
      await (await import("@/lib/facebook")).fbEditMessage(p.published.fb.id, p.caption);
      return NextResponse.json({ post: await setPublished(p.id, { fb: { ...p.published.fb, at: now() } }) });
    }
    const up = unpublish.safeParse(raw);
    if (up.success) {
      const p = await getPost(up.data.unpublish.id);
      if (!p) return NextResponse.json({ error: "Post not found" }, { status: 404 });
      const from = up.data.unpublish.from;
      const ids = from === "ig" ? [p.published.ig, ...(p.published.igStory ?? [])] : [p.published.fb, ...(p.published.fbStory ?? [])];
      const errors: string[] = [];
      for (const x of ids.filter(Boolean) as Published[]) {
        try { if (from === "ig") await (await import("@/lib/instagram")).igDelete(x.id); else await (await import("@/lib/facebook")).fbDelete(x.id); }
        catch (e) { errors.push((e as Error).message); }
      }
      const post = await setPublished(p.id, from === "ig" ? { ig: undefined, igStory: undefined } : { fb: undefined, fbStory: undefined });
      return NextResponse.json({ post, errors });
    }
    const rm = remove.safeParse(raw);
    if (rm.success) { await deletePost(rm.data.remove.id); return NextResponse.json({ ok: true }); }
    return NextResponse.json({ error: "Unknown request" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
