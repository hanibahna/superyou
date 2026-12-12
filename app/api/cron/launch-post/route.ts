import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";

// One-off: publishes the website launch post (30% off Avène, A-Derma, Ducray, René Furterer) to Instagram and Facebook.
// Run by Vercel Cron (vercel.json), so it carries CRON_SECRET. Posts once only: a flag in the database stops repeats.
// The post is also saved in Admin → Marketing → Post studio with its published links.
export const maxDuration = 120;

const FLAG = "launch30:posted";
const IMAGE = "https://www.superyoulb.com/promo/launch30-post.jpg";
const CAPTION = `🎄 Our website is live! To celebrate, enjoy 30% off Avène, A-Derma, Ducray and René Furterer, for 48 hours only.

Shop now on superyoulb.com 🛍️`;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  const done = (await db.cmd(["HGETALL", FLAG])) as string[] | null;
  const state: Record<string, string> = {};
  for (let i = 0; done && i < done.length; i += 2) state[done[i]] = done[i + 1];
  const { savePost, setPublished } = await import("@/lib/studio-store");
  const blank = { kicker: "", title: "", body: "", items: [] as string[], cta: "" };
  const p = state.post
    ? { id: state.post }
    : await savePost({ name: "Website launch: 30% off Avène, A-Derma, Ducray, Furterer", format: "feed", theme: "christmas", slides: [{ ...blank, layout: "full", image: IMAGE, fit: "cover" }], caption: CAPTION });
  if (!state.post) await db.cmd(["HSET", FLAG, "post", p.id]);
  const out: Record<string, unknown> = { post: p.id };
  const at = new Date().toISOString();
  if (!state.ig) {
    try {
      const r = await (await import("@/lib/instagram")).igPostImage(IMAGE, CAPTION);
      await db.cmd(["HSET", FLAG, "ig", JSON.stringify(r)]);
      await setPublished(p.id, { ig: { ...r, at, version: 1 } });
      out.ig = r;
    } catch (e) { out.igError = (e as Error).message; }
  } else out.ig = "already posted";
  if (!state.fb) {
    try {
      const r = await (await import("@/lib/facebook")).fbPostPhotos([IMAGE], CAPTION);
      await db.cmd(["HSET", FLAG, "fb", r.id]);
      await setPublished(p.id, { fb: { id: r.id, link: `https://www.facebook.com/${r.id}`, at, version: 1 } });
      out.fb = r.id;
    } catch (e) { out.fbError = (e as Error).message; }
  } else out.fb = "already posted";
  await db.cmd(["HSET", FLAG, "lastRun", JSON.stringify({ at, ...out })]);
  console.log("launch-post", JSON.stringify(out));
  return NextResponse.json(out);
}
