import { type NextRequest } from "next/server";
import { imgSource } from "@/lib/img-server";

// Product photos served from SuperYou's own address. Cached by the CDN for a year.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code;
  const src = imgSource(code);
  if (!src) return new Response("Not found", { status: 404 });
  const w = Math.min(2000, Math.max(40, Number(req.nextUrl.searchParams.get("w")) || 800));
  // Asked for .jpg but the photo is WebP/PNG/GIF: converted here, on white (the Meta catalog takes JPG/PNG).
  // ?sq=1 (the Meta feed): always a 1000×1000 JPG on white, so small photos meet Meta's 500px minimum.
  const sq = req.nextUrl.searchParams.get("sq") === "1";
  const toJpg = sq || (code.endsWith(".jpg") && !/\.jpe?g$/i.test(src));
  const up = await fetch(`${src}?width=${w}`, { cache: "force-cache" }).catch(() => null);
  if (!up?.ok || !up.body) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  if (toJpg) {
    try {
      const sharp = (await import("sharp")).default;
      let im = sharp(Buffer.from(await up.arrayBuffer())).flatten({ background: "#ffffff" });
      if (sq) im = im.resize(1000, 1000, { fit: "contain", background: "#ffffff" });
      const jpg = await im.jpeg({ quality: 86, mozjpeg: true }).toBuffer();
      return new Response(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" } });
    } catch (e) {
      console.error("[img jpg]", e);
      return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
    }
  }
  return new Response(up.body, {
    headers: {
      "Content-Type": up.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
    },
  });
}
