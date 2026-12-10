import "server-only";

import sharp from "sharp";
import { put } from "@vercel/blob";
import { slideSchema, type Format, type Slide } from "@/lib/studio";

// Post studio › "Rebuild from a picture": an uploaded graphic (an infographic, a brand visual, a screenshot)
// is read by Claude and turned into SuperYou pages: the message rewritten in our own words, laid out in our
// layouts (cover, text, steps, picture). The photo inside the graphic is reused only when the admin says we
// may (our own picture or one we have the rights to); otherwise the pages are text-only and a picture can be
// added after.

export type Suggestion = { id: string; slug: string; brand: string; name: string; price: number; image: string; why: string };
type Out = { slides: Slide[]; caption: string; note: string; suggestions: Suggestion[] };
type Box = { x: number; y: number; w: number; h: number };
type Seen = {
  pages: { layout: Slide["layout"]; kicker?: string; title: string; body?: string; items?: string[]; cta?: string; photo?: number | null; usePhoto?: boolean }[];
  caption: string;
  photos?: ({ i?: number } & Box)[] | null;
  photo?: Box | null;
  note?: string;
  searches?: string[];
};

const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** One or several pictures (e.g. every page of a carousel) are read together and rebuilt as one post. */
export async function rebuildFromImage(urls: string | string[], opts: { usePhoto?: boolean; format: Format; product?: string; pages?: number }): Promise<Out> {
  const list = (Array.isArray(urls) ? urls : [urls]).slice(0, 10);
  const srcs = await Promise.all(list.map(async (url) => {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`Couldn't open a picture (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }));
  const side = srcs.length > 4 ? 1000 : 1568;
  const jpegs = await Promise.all(srcs.map((src) => sharp(src).rotate().resize(side, side, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer()));
  const n = srcs.length;

  const key = await (await import("@/lib/extras")).anthropicKey();
  if (!key) throw new Error("No Claude API key set (Admin → Settings)");
  const pagesHint = opts.pages ? `exactly ${opts.pages} ${opts.format === "story" ? "stories" : "pages (a carousel)"}${n > opts.pages ? `: condense the ${n} pictures, merging related points and dropping repeats, but keep every key idea` : ""}` : opts.format === "story" ? (n > 1 ? `1 to ${Math.min(10, n + 1)} stories` : "1 to 3 stories") : n > 1 ? `${Math.min(n, 10)} to ${Math.min(10, n + 2)} pages (a carousel)` : "1 to 4 pages (a carousel)";
  const prompt = `You are SuperYou's social media designer. SuperYou is an online beauty and parapharmacy shop in Lebanon (original products, delivered in 2-5 days, paid on delivery).
${n > 1 ? `These ${n} pictures (numbered 0 to ${n - 1} in the order given) are social media graphics someone sent us as inspiration. Treat them as ONE post (often the pages of one carousel, in order). Rebuild their combined MESSAGE` : "This picture is a social media graphic someone sent us as inspiration. Rebuild its MESSAGE"} as SuperYou ${pagesHint} for Instagram/Facebook in our own layouts.

Rules:
- Rewrite everything in your own words, in a warm, clear, expert voice. Do not copy sentences from the picture word for word (short generic phrases like "dry skin" are fine).
- No medical claims: no "cures", "treats", "heals", "prevents". Use "can help", "may feel", "looks". Beauty and care language only. Add nothing the picture doesn't support.
- Never name another shop, brand account, website or person that appears in the picture. Product brand names are fine only if the picture is clearly about that product.
- Layouts: "cover" (strong title + short line, first page), "steps" (a list of 2-6 points, each one short line), "text" (a title and a short paragraph), "image" (a photo with a short title).
- Lengths: kicker ≤ 40 characters (a small label like "Skin tips"), title ≤ 70, body ≤ 220, each item ≤ 90, cta ≤ 24 (e.g. "Shop now", "Save this post").
- Use one page per idea; split a long list over two steps pages. The last page ends with a cta.
- caption: 2-4 short lines for Instagram in our voice, then 4-8 relevant hashtags (#SuperYouLB first). No medical claims.
${opts.product ? `- The post is meant to feature this product of ours: ${opts.product}. Mention it on the last page.` : ""}
- photos: for EVERY picture give one box {"i": picture number, x, y, w, h} as fractions 0-1 of that picture (x,y = top-left). Pick its best visual part to reuse: the product, face, texture or photograph, as large as possible while leaving out overlaid text, logos, handles and watermarks. If text sits on top of the photo, choose the largest area with the least text. If a picture is pure text, return its most visual area anyway.
- On each page set "photo" to the number of the picture whose photo fits that page best, or null for a text-only page. The cover always gets a photo; use each picture's photo at least once where it makes sense, and keep at least every other page photo-free if the text is long.
- searches: 3 to 6 short shop search phrases (2-4 words each, e.g. "hyaluronic acid serum", "ceramide moisturizer", "gentle cleanser") for product TYPES that fit this topic and that a beauty/parapharmacy shop sells. Product types and key ingredients, not brand names.
- note: one short line for the admin about anything you left out or couldn't read.

Reply with JSON only:
{"pages":[{"layout":"cover","kicker":"","title":"","body":"","items":[],"cta":"","photo":0}],"caption":"","photos":[{"i":0,"x":0,"y":0,"w":1,"h":0.5}],"searches":[""],"note":""}`;

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_STUDIO_MODEL || "claude-sonnet-5-5",
      max_tokens: 4000,
      messages: [{ role: "user", content: [...jpegs.flatMap((j, i) => [...(n > 1 ? [{ type: "text", text: `Picture ${i}:` }] : []), { type: "image", source: { type: "base64", media_type: "image/jpeg", data: j.toString("base64") } }]), { type: "text", text: prompt }] }],
    }),
    signal: AbortSignal.timeout(240_000),
  });
  if (!r.ok) throw new Error(`Claude couldn't read the picture (${r.status})`);
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  const text = j.content?.find((c) => c.type === "text")?.text ?? "";
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude didn't return a layout, try again");
  const seen = JSON.parse(m[0]) as Seen;

  // Each picture's photo, always reused: cropped to the part Claude judged best, clear of its text.
  const boxes: Box[] = srcs.map((_, i) => {
    const b = (seen.photos ?? []).find((p, k) => (p.i ?? k) === i) ?? (i === 0 ? seen.photo : null);
    return b && b.w > 0.05 && b.h > 0.05 ? b : { x: 0, y: 0, w: 1, h: 1 };
  });
  const photoUrls: string[] = opts.usePhoto === false ? [] : await Promise.all(srcs.map(async (src, i) => {
    const b = boxes[i];
    const meta = await sharp(src).rotate().metadata();
    const W = meta.width ?? 0, H = meta.height ?? 0;
    const left = Math.max(0, Math.round(b.x * W)), top = Math.max(0, Math.round(b.y * H));
    const width = Math.min(W - left, Math.round(b.w * W)), height = Math.min(H - top, Math.round(b.h * H));
    if (width <= 60 || height <= 60 || !process.env.BLOB_READ_WRITE_TOKEN) return "";
    const crop = await sharp(src).rotate().extract({ left, top, width, height }).jpeg({ quality: 90 }).toBuffer();
    return (await put("studio/rebuilt.jpg", crop, { access: "public", addRandomSuffix: true, contentType: "image/jpeg" })).url;
  }));

  const max = opts.pages ?? (n > 1 ? 10 : opts.format === "story" ? 3 : 6);
  const pages = (seen.pages ?? []).slice(0, max);
  const pick = (p: Seen["pages"][number]) => (typeof p.photo === "number" && p.photo >= 0 && p.photo < n ? p.photo : p.usePhoto ? 0 : -1);
  if (pages.length && pick(pages[0]) < 0) pages[0].photo = 0;
  const slides: Slide[] = pages.map((p) => {
    const layout: Slide["layout"] = ["cover", "text", "steps", "image"].includes(p.layout) ? p.layout : "text";
    const k = pick(p);
    const photoUrl = k >= 0 ? photoUrls[k] ?? "" : "";
    const withPhoto = !!photoUrl;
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
  const suggestions = await suggestProducts((seen.searches ?? []).map((q) => clip(q, 60)).filter(Boolean).slice(0, 6)).catch(() => []);
  return { slides, caption: String(seen.caption ?? "").trim().slice(0, 2200), note, suggestions };
}

/** Products from our shop that fit the post's topic: the best in-stock matches for each search, with a photo. */
export async function suggestProducts(searches: string[], limit = 12): Promise<Suggestion[]> {
  if (!searches.length) return [];
  // Exactly what customers can see and buy: the live storefront catalog (active, not hidden, duplicate copies
  // folded, excluded/removed items gone, live prices), in stock and with a photo.
  const [{ getTaxonomy }, { liveProducts }, { searchProducts }, { getSearchSettings }] = await Promise.all([import("@/lib/catalog"), import("@/lib/pricing"), import("@/lib/search"), import("@/lib/site-store")]);
  const [live, tax, ss] = await Promise.all([liveProducts(), getTaxonomy(), getSearchSettings()]);
  const pool = live.list.filter((p) => p.status === "active" && p.inStock && p.image && p.price > 0);
  const per = searches.map((q) => searchProducts(pool, q, tax, ss).slice(0, 6).map((p) => ({ p, q })));
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  // Round-robin over the searches so each product type is represented.
  for (let r = 0; r < 6 && out.length < limit; r++)
    for (const list of per) {
      const hit = list[r];
      if (!hit) continue;
      const nk = `${hit.p.brand} ${hit.p.name}`.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seen.has(hit.p.slug) || seen.has(nk) || out.length >= limit) continue;
      seen.add(hit.p.slug); seen.add(nk);
      out.push({ id: hit.p.id, slug: hit.p.slug, brand: hit.p.brand, name: hit.p.name, price: hit.p.price, image: hit.p.image ?? "", why: hit.q });
    }
  return out;
}

/** "Update": the admin asks for changes in plain words and Claude revises the current pages and caption.
 *  Pictures stay attached to their pages (a page can keep, move or drop a picture, never invent one). */
export async function revisePost(input: { slides: Slide[]; caption: string; format: Format; request: string }): Promise<{ slides: Slide[]; caption: string; note: string }> {
  const key = await (await import("@/lib/extras")).anthropicKey();
  if (!key) throw new Error("No Claude API key set (Admin → Settings)");
  const current = input.slides.map((s, i) => ({ page: i, layout: s.layout, kicker: s.kicker, title: s.title, body: s.body, items: s.items, cta: s.cta, hasPicture: !!s.image }));
  const prompt = `You are SuperYou's social media designer. SuperYou is an online beauty and parapharmacy shop in Lebanon (original products, delivered in 2-5 days, paid on delivery).
Here is a ${input.format === "story" ? "story sequence" : "carousel post"} (JSON), and its caption:
${JSON.stringify(current)}
Caption: ${JSON.stringify(input.caption)}

The admin asks for these changes:
"""${input.request}"""

Apply exactly what is asked and keep everything else as it is. Rules:
- Keep the post in the language it is written in (if it is in Arabic, write in natural Arabic, keeping brand names in Latin letters).
- No medical claims ("cures", "treats", "heals", "prevents"); use "can help", "may feel", "looks".
- Never name another shop, website or social account.
- Layouts: "cover", "steps" (2-6 short items), "text", "image" (a picture with a short title; only on a page with a picture).
- Lengths: kicker ≤ 40, title ≤ 70, body ≤ 220, each item ≤ 90, cta ≤ 24. At most 10 pages.
- Pictures: for each page set "picture" to the page number of the ORIGINAL page whose picture it should show (usually its own), or null. Only original pages with hasPicture true have one. Never invent pictures.
- Keep product names and prices exactly as written.
- caption: change only if asked or if the pages changed so much that it no longer fits.

Reply with JSON only:
{"pages":[{"layout":"cover","kicker":"","title":"","body":"","items":[],"cta":"","picture":0}],"caption":"","note":"one short line on what you changed"}`;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_STUDIO_MODEL || "claude-sonnet-5-5", max_tokens: 4000, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!r.ok) throw new Error(`Claude couldn't update the post (${r.status})`);
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  const m = (j.content?.find((c) => c.type === "text")?.text ?? "").match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude didn't return the update, try again");
  const out = JSON.parse(m[0]) as { pages?: (Seen["pages"][number] & { picture?: number | null })[]; caption?: string; note?: string };
  const slides: Slide[] = (out.pages ?? []).slice(0, 10).map((p) => {
    const from = typeof p.picture === "number" ? input.slides[p.picture] : undefined;
    const image = from?.image ?? "";
    const layout: Slide["layout"] = ["cover", "text", "steps", "image"].includes(p.layout) ? p.layout : "text";
    return slideSchema.parse({
      layout: layout === "image" && !image ? "text" : layout,
      kicker: clip(p.kicker, 60), title: clip(p.title, 140), body: clip(p.body, 600),
      items: (p.items ?? []).map((x) => clip(x, 140)).filter(Boolean).slice(0, 6),
      image, fit: image ? from?.fit ?? "cover" : "contain", cta: clip(p.cta, 60),
    }) as Slide;
  });
  if (!slides.length) throw new Error("The update came back empty, try again");
  return { slides, caption: String(out.caption ?? input.caption).trim().slice(0, 2200), note: clip(out.note, 200) };
}

/** Arabic version of a post: not word-for-word. Claude takes each page's whole meaning and writes it the way a
 *  Lebanese beauty brand would in Arabic, then fits it to the same layouts. Pictures stay on the same pages. */
export async function translatePost(input: { slides: Slide[]; caption: string; format: Format }): Promise<{ slides: Slide[]; caption: string; note: string }> {
  const key = await (await import("@/lib/extras")).anthropicKey();
  if (!key) throw new Error("No Claude API key set (Admin → Settings)");
  const pages = input.slides.map((s, i) => ({ page: i, layout: s.layout, kicker: s.kicker, title: s.title, body: s.body, items: s.items, cta: s.cta }));
  const prompt = `You are a senior Arabic copywriter for SuperYou, an online beauty and parapharmacy shop in Lebanon (original products, delivered in 2-5 days, paid on delivery). Its customers are mostly Lebanese women and men who read Arabic on Instagram and Facebook.

Write the Arabic version of this ${input.format === "story" ? "story sequence" : "post"}. This is transcreation, not translation:
- First understand what each page is trying to say and make the reader feel. Then write it from scratch in natural, fluent Arabic, as if it had been written in Arabic first. Never follow the English word order or sentence structure, never translate idioms literally, and restructure sentences freely.
- Register: clear, warm Modern Standard Arabic that reads naturally to Lebanese readers (light and friendly, never stiff or academic; no heavy dialect, no Egyptian or Gulf slang). Address the reader in the feminine singular (تِ / ي) when the English says "you", unless the content is clearly for men or for babies/parents, then use a neutral form.
- Keep brand names, product names and ingredient names that are brands (e.g. "La Roche-Posay", "Bioderma Atoderm") in Latin letters exactly as written. Common ingredients can be in Arabic with the familiar name (e.g. حمض الهيالورونيك, السيراميد, فيتامين C).
- Keep every price, number, %, size and date exactly; write prices as "$34". Keep "superyoulb.com" as is. Hashtags: keep #SuperYouLB and the English hashtags, and add 2-4 Arabic hashtags that people actually use (e.g. #عناية_بالبشرة).
- No medical claims (no يعالج، يشفي، يمنع). Use يساعد، قد، يمنح مظهراً... Never name another shop or website.
- Fit the design: Arabic headlines short and punchy. kicker ≤ 30 characters, title ≤ 60, body ≤ 200, each item ≤ 80, cta ≤ 20 (e.g. "تسوّقي الآن", "اسحبي للمزيد", "احفظي المنشور"). Same number of pages and items, same layouts, page by page.
- caption: rewrite the caption in Arabic the same way (not a translation), same length or shorter, emojis allowed where the English has them.

Pages (JSON):
${JSON.stringify(pages)}
Caption: ${JSON.stringify(input.caption)}

Reply with JSON only:
{"pages":[{"kicker":"","title":"","body":"","items":[],"cta":""}],"caption":"","note":"one short line in English for the admin about any choice worth checking"}`;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_STUDIO_MODEL || "claude-sonnet-5-5", max_tokens: 5000, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!r.ok) throw new Error(`Claude couldn't translate the post (${r.status})`);
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  const m = (j.content?.find((c) => c.type === "text")?.text ?? "").match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude didn't return the Arabic version, try again");
  const out = JSON.parse(m[0]) as { pages?: { kicker?: string; title?: string; body?: string; items?: string[]; cta?: string }[]; caption?: string; note?: string };
  const slides = input.slides.map((s, i) => {
    const a = out.pages?.[i] ?? {};
    return slideSchema.parse({
      ...s,
      kicker: clip(a.kicker, 60), title: clip(a.title, 140), body: clip(a.body, 600),
      items: s.items.map((_, k) => clip(a.items?.[k], 140)).filter(Boolean).slice(0, 6),
      cta: clip(a.cta, 60),
    }) as Slide;
  });
  return { slides, caption: String(out.caption ?? "").trim().slice(0, 2200), note: clip(out.note, 200) };
}
