import "server-only";

import sharp from "sharp";
import { put } from "@vercel/blob";
import { slideSchema, type Format, type Slide } from "@/lib/studio";

// Post studio › "Rebuild from a picture": an uploaded graphic (an infographic, a brand visual, a screenshot)
// is read by Claude and turned into SuperYou pages: the message rewritten in our own words, laid out in our
// layouts (cover, text, steps, picture). The photo inside the graphic is reused only when the admin says we
// may (our own picture or one we have the rights to); otherwise the pages are text-only and a picture can be
// added after.

type Out = { slides: Slide[]; caption: string; note: string };
type Seen = {
  pages: { layout: Slide["layout"]; kicker?: string; title: string; body?: string; items?: string[]; cta?: string; usePhoto?: boolean }[];
  caption: string;
  photo?: { x: number; y: number; w: number; h: number } | null;
  note?: string;
};

const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export async function rebuildFromImage(url: string, opts: { usePhoto?: boolean; format: Format; product?: string }): Promise<Out> {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Couldn't open the picture (${res.status})`);
  const src = Buffer.from(await res.arrayBuffer());
  const jpeg = await sharp(src).rotate().resize(1568, 1568, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer();

  const key = await (await import("@/lib/extras")).anthropicKey();
  if (!key) throw new Error("No Claude API key set (Admin → Settings)");
  const pagesHint = opts.format === "story" ? "1 to 3 stories" : "1 to 4 pages (a carousel)";
  const prompt = `You are SuperYou's social media designer. SuperYou is an online beauty and parapharmacy shop in Lebanon (original products, delivered in 2-5 days, paid on delivery).
This picture is a social media graphic someone sent us as inspiration. Rebuild its MESSAGE as SuperYou ${pagesHint} for Instagram/Facebook in our own layouts.

Rules:
- Rewrite everything in your own words, in a warm, clear, expert voice. Do not copy sentences from the picture word for word (short generic phrases like "dry skin" are fine).
- No medical claims: no "cures", "treats", "heals", "prevents". Use "can help", "may feel", "looks". Beauty and care language only. Add nothing the picture doesn't support.
- Never name another shop, brand account, website or person that appears in the picture. Product brand names are fine only if the picture is clearly about that product.
- Layouts: "cover" (strong title + short line, first page), "steps" (a list of 2-6 points, each one short line), "text" (a title and a short paragraph), "image" (a photo with a short title).
- Lengths: kicker ≤ 40 characters (a small label like "Skin tips"), title ≤ 70, body ≤ 220, each item ≤ 90, cta ≤ 24 (e.g. "Shop now", "Save this post").
- Use one page per idea; split a long list over two steps pages. The last page ends with a cta.
- caption: 2-4 short lines for Instagram in our voice, then 4-8 relevant hashtags (#SuperYouLB first). No medical claims.
${opts.product ? `- The post is meant to feature this product of ours: ${opts.product}. Mention it on the last page.` : ""}
- photo: ALWAYS give a box, as fractions 0-1 of the image (x,y = top-left). Pick the best visual part of the picture to reuse: the product, face, texture or photograph, as large as possible while leaving out overlaid text, logos, handles and watermarks. If text sits on top of the photo, choose the largest area with the least text. Only if the picture is pure text, return the most visual area anyway. Set usePhoto true on the page(s) where it fits best: always the cover, plus at most one more.
- note: one short line for the admin about anything you left out or couldn't read.

Reply with JSON only:
{"pages":[{"layout":"cover","kicker":"","title":"","body":"","items":[],"cta":"","usePhoto":false}],"caption":"","photo":{"x":0,"y":0,"w":1,"h":0.5},"note":""}`;

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_STUDIO_MODEL || "claude-sonnet-5-5",
      max_tokens: 2500,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } }, { type: "text", text: prompt }] }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok) throw new Error(`Claude couldn't read the picture (${r.status})`);
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  const text = j.content?.find((c) => c.type === "text")?.text ?? "";
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude didn't return a layout, try again");
  const seen = JSON.parse(m[0]) as Seen;

  // The photo inside the graphic, always reused: cropped to the part Claude judged best, clear of its text.
  let photoUrl = "";
  const b = seen.photo && seen.photo.w > 0.05 && seen.photo.h > 0.05 ? seen.photo : { x: 0, y: 0, w: 1, h: 1 };
  if (opts.usePhoto !== false) {
    const meta = await sharp(src).rotate().metadata();
    const W = meta.width ?? 0, H = meta.height ?? 0;
    const left = Math.max(0, Math.round(b.x * W)), top = Math.max(0, Math.round(b.y * H));
    const width = Math.min(W - left, Math.round(b.w * W)), height = Math.min(H - top, Math.round(b.h * H));
    if (width > 60 && height > 60) {
      const crop = await sharp(src).rotate().extract({ left, top, width, height }).jpeg({ quality: 90 }).toBuffer();
      if (process.env.BLOB_READ_WRITE_TOKEN) photoUrl = (await put("studio/rebuilt.jpg", crop, { access: "public", addRandomSuffix: true, contentType: "image/jpeg" })).url;
    }
  }

  const max = opts.format === "story" ? 3 : 6;
  const pages = (seen.pages ?? []).slice(0, max);
  if (pages.length && !pages.some((p) => p.usePhoto)) pages[0].usePhoto = true;
  const slides: Slide[] = pages.map((p) => {
    const layout: Slide["layout"] = ["cover", "text", "steps", "image"].includes(p.layout) ? p.layout : "text";
    const withPhoto = !!photoUrl && !!p.usePhoto;
    const s: Slide = {
      layout: layout === "image" && !withPhoto ? "text" : layout,
      kicker: clip(p.kicker, 60),
      title: clip(p.title, 140),
      body: clip(p.body, 600),
      items: (p.items ?? []).map((x) => clip(x, 140)).filter(Boolean).slice(0, 6),
      image: withPhoto ? photoUrl : "",
      fit: withPhoto ? "cover" : "contain",
      cta: clip(p.cta, 60),
    };
    return slideSchema.parse(s) as Slide;
  });
  if (!slides.length) throw new Error("Nothing readable in this picture");
  const note = clip(seen.note, 200);
  return { slides, caption: String(seen.caption ?? "").trim().slice(0, 2200), note };
}
