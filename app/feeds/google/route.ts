import { fullName } from "@/lib/data/catalog";
import { getProductsDetailed } from "@/lib/catalog";
import { shopImg } from "@/lib/img-server";
import { liveProducts } from "@/lib/pricing";
import { siteUrl } from "@/lib/seo";
import { getSettings } from "@/lib/site-store";
import { googleExcludedSet, isGoogleExcluded } from "@/lib/google-feed-exclude";

// Free Google Shopping feed for Merchant Center: add  https://<your domain>/feeds/google  as a
// scheduled fetch (daily). One item per size/shade; sizes of a product share item_group_id.
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Google Shopping doesn't allow contraception or sexual-wellness products in Lebanon; they stay on the site.
const NOT_FOR_GOOGLE_BRAND = /^(durex|pasante|skyn|manix|trojan|sico|control)$/i;
const NOT_FOR_GOOGLE_NAME = /\bcondoms?\b|lubricant|lubricating gel|pleasure gel|intimate pleasure|contracepti/i;

// Only real barcodes (8, 12, 13 or 14 digits): a wrong GTIN gets the product disapproved.
const gtinOk = (b?: string) => !!b && /^\d{8}$|^\d{12,14}$/.test(b);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

// Streamed in batches (the full feed is ~50 MB), so it never has to sit in memory at once.
export async function GET() {
  const [live, settings, excluded] = await Promise.all([liveProducts(), getSettings(), googleExcludedSet()]);
  const base = siteUrl();
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctl) {
  ctl.enqueue(enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>
<title>${esc(settings.store.name)}</title><link>${base}</link><description>${esc(settings.store.tagline)}</description>
`));
  for (let i = 0; i < live.list.length; i += 500) {
    const items: string[] = [];
    const chunk = live.list.slice(i, i + 500);
    const details = new Map((await getProductsDetailed(chunk.map((p) => p.id))).map((d) => [d.id, d]));
    for (const p of chunk) {
      if (!(p.price > 0)) continue; // sold-out items with no price yet
      if (NOT_FOR_GOOGLE_BRAND.test(p.brand) || NOT_FOR_GOOGLE_NAME.test(`${p.name} ${p.variant ?? ""}`)) continue;
      const d = details.get(p.id);
      // Own /img/ address as a JPG (no supplier server shows; Merchant Center prefers JPG/PNG over WebP).
      const abs = (x?: string) => { const s0 = shopImg(x); const s = s0?.startsWith("/img/") ? `${s0.replace(/\.(webp|png|gif)$/i, ".jpg")}?w=1080&sq=1` : s0; return s?.startsWith("/") ? base + s : s; };
      const image = abs(p.image ?? d?.images?.[0]);
      if (!image) continue; // Google requires an image
      const sale = p.compareAt && p.compareAt > p.price;
      const title = `${fullName(p.brand, p.name)}${p.variant ? ` - ${p.variant}` : p.size ? ` ${p.size}` : ""}`.slice(0, 150);
      if (isGoogleExcluded(excluded, p.sku, title)) continue; // rejected by Merchant Center policy: site only
      items.push(`<item>
<g:id>${esc(p.sku)}</g:id><g:title>${esc(title)}</g:title>
<g:description>${esc((d?.description || title).slice(0, 4900))}</g:description>
<g:link>${base}/products/${p.slug}/?v=${p.id}</g:link><g:image_link>${esc(image)}</g:image_link>
${(d?.images ?? []).slice(1, 6).map((u) => `<g:additional_image_link>${esc(abs(u)!)}</g:additional_image_link>`).join("")}
<g:availability>${p.inStock ? "in_stock" : "out_of_stock"}</g:availability><g:condition>new</g:condition>
<g:price>${(sale ? p.compareAt! : p.price).toFixed(2)} USD</g:price>${sale ? `<g:sale_price>${p.price.toFixed(2)} USD</g:sale_price>` : ""}
<g:brand>${esc(p.brand)}</g:brand>${gtinOk(p.barcode) ? `<g:gtin>${esc(p.barcode!)}</g:gtin>` : "<g:identifier_exists>no</g:identifier_exists>"}
<g:item_group_id>${esc(p.slug)}</g:item_group_id><g:google_product_category>469</g:google_product_category><g:product_type>${esc(p.category)}</g:product_type>
<g:shipping><g:country>LB</g:country><g:price>${(settings.delivery.freeThreshold > 0 && p.price >= settings.delivery.freeThreshold ? 0 : settings.delivery.fee).toFixed(2)} USD</g:price></g:shipping>
</item>`);
    }
    ctl.enqueue(enc.encode(items.join("\n") + "\n"));
  }
  ctl.enqueue(enc.encode("</channel></rss>"));
  ctl.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=3600" } });
}
