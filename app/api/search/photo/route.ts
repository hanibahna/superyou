import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getTaxonomy } from "@/lib/catalog";
import { toCards } from "@/lib/listing";
import { liveProducts } from "@/lib/pricing";
import { limited } from "@/lib/ratelimit";
import { norm, searchProducts } from "@/lib/search";
import { getSearchSettings } from "@/lib/site-store";

export const maxDuration = 60;

// Search by photo: the shopper snaps a product (box, bottle, label or barcode); Claude reads the brand, product
// name, size/shade and any barcode digits, and we look it up in the live shop. The picture isn't stored.
const body = z.object({ image: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/).max(2_500_000) });

type Seen = { found: boolean; brand?: string; product?: string; variant?: string; barcode?: string; searches?: string[]; kind?: string };

export async function POST(req: NextRequest) {
  const slow = await limited(req, "photo-search", 20);
  if (slow) return slow;
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please send a photo (JPEG or PNG)." }, { status: 400 });
  const key = await (await import("@/lib/extras")).anthropicKey();
  if (!key) return NextResponse.json({ error: "Photo search is not available right now." }, { status: 503 });
  const [, media, data] = b.data.image.match(/^data:(image\/\w+);base64,(.*)$/) ?? [];

  const prompt = `This photo was taken by a shopper on a beauty, parapharmacy and supplements shop website. Identify the product in it, reading the packaging (brand, product line and name, size, shade, SPF) and any barcode digits printed under the barcode.
Reply with JSON only:
{"found":true,"brand":"","product":"","variant":"","barcode":"","kind":"","searches":["",""]}
- found: false if there is no identifiable product (then explain nothing, leave the rest empty).
- brand: the brand as printed (e.g. "La Roche-Posay"). product: the product line and name (e.g. "Cicaplast Baume B5+"). variant: size/shade/SPF if visible.
- barcode: only digits you can actually read (8-14 digits), else "".
- kind: the product type in 1-3 words (e.g. "repair balm", "sunscreen", "shampoo").
- searches: 2-4 short shop searches from most to least specific, e.g. "La Roche-Posay Cicaplast Baume B5", "Cicaplast", "La Roche-Posay repair balm".`;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_VISION_MODEL || "claude-sonnet-5-5", max_tokens: 500, messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: media, data } }, { type: "text", text: prompt }] }] }),
    signal: AbortSignal.timeout(45_000),
  }).catch(() => null);
  if (!r?.ok) return NextResponse.json({ error: "We couldn't read the photo, please try again." }, { status: 502 });
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  let seen: Seen = { found: false };
  try { seen = JSON.parse((j.content?.find((c) => c.type === "text")?.text ?? "").match(/\{[\s\S]*\}/)?.[0] ?? "{}"); } catch { /* not found */ }
  if (!seen.found) return NextResponse.json({ seen: null, products: [], query: "" });

  const [live, tax, ss] = await Promise.all([liveProducts(), getTaxonomy(), getSearchSettings()]);
  const pool = live.list;
  const picked: typeof pool = [];
  const add = (list: typeof pool) => { for (const p of list) if (!picked.some((x) => x.slug === p.slug)) picked.push(p); };
  // 1) Exact barcode. 2) Each search, most specific first, keeping only the right brand when we know it.
  const code = String(seen.barcode ?? "").replace(/\D/g, "");
  if (code.length >= 8) add(pool.filter((p) => p.barcode && String(p.barcode).replace(/\D/g, "").endsWith(code.slice(-12))));
  const brand = norm(seen.brand ?? "");
  const searches = [[seen.brand, seen.product, seen.variant].filter(Boolean).join(" "), [seen.brand, seen.product].filter(Boolean).join(" "), ...(seen.searches ?? [])].map((s) => s.trim()).filter((s, i, a) => s.length > 1 && a.indexOf(s) === i).slice(0, 5);
  for (const q of searches) {
    let hits = searchProducts(pool, q, tax, ss);
    if (brand) { const same = hits.filter((p) => norm(p.brand).includes(brand) || brand.includes(norm(p.brand))); if (same.length) hits = same; }
    add(hits.slice(0, 8));
    if (picked.length >= 8) break;
  }
  const inStockFirst = [...picked.filter((p) => p.inStock), ...picked.filter((p) => !p.inStock)];
  const products = toCards(inStockFirst.slice(0, 12)).slice(0, 8).map((c) => ({ slug: c.slug, name: c.name, brand: c.brand, price: c.price, image: c.image, inStock: c.inStock, variantCount: c.variantCount }));
  return NextResponse.json({ seen: { brand: seen.brand ?? "", product: seen.product ?? "", variant: seen.variant ?? "" }, products, query: searches[1] || searches[0] || "" }, { headers: { "Cache-Control": "no-store" } });
}
