import { NextResponse } from "next/server";
import { getPost } from "@/lib/studio-store";
import { renderSlide } from "@/lib/studio-render";

export const maxDuration = 60;

// A Post studio slide as a JPEG (Instagram and Facebook fetch these when publishing). /api/studio/<id>/<n>.jpg
export async function GET(req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  const i = Number(n.replace(/\.jpe?g$/i, ""));
  const p = await getPost(id);
  const ar = new URL(req.url).searchParams.get("l") === "ar";
  const slides = ar ? p?.ar?.slides ?? [] : p?.slides ?? [];
  if (!p || !Number.isInteger(i) || i < 1 || i > slides.length) return new NextResponse("Not found", { status: 404 });
  try {
    const jpg = await renderSlide({ slide: slides[i - 1], format: p.format, theme: p.theme, n: i, of: p.format === "story" ? 1 : slides.length, lang: ar ? "ar" : "en" });
    return new NextResponse(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=300, s-maxage=86400" } });
  } catch (e) {
    return new NextResponse(`Couldn't draw this slide: ${(e as Error).message}`, { status: 500 });
  }
}
