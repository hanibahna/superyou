import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { checkLink } from "@/lib/superprice-claim";

// "Found it cheaper?": the shopper sends the other shop's product link and their WhatsApp number;
// we check it now and send a personal SuperPrice code on WhatsApp (or pass it to the team).
const body = z.object({
  productId: z.string().min(1).max(120),
  url: z.string().trim().url().max(500),
  phone: z.string().trim().min(7).max(20),
  name: z.string().trim().max(60).optional(),
  consent: z.literal(true),
});

export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "spcheck", 10);
  if (tooMany) return tooMany;
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Paste the full link (starting with https://) and your WhatsApp number." }, { status: 400 });
  const r = await checkLink(b.data).catch((e) => (console.error("[superprice check]", e), null));
  if (!r) return NextResponse.json({ error: "Something went wrong. Send us the link on WhatsApp instead." }, { status: 500 });
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}
