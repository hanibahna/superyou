import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { productReviews, updateReview } from "@/lib/growth-store";

// App and website: a shopper reports a review as abusive or wrong. It is hidden at once (back to "pending")
// and waits in Admin → Reviews for the team to approve or delete it.
export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "review-report", 20);
  if (tooMany) return tooMany;
  const p = z.object({ slug: z.string().min(1).max(200), id: z.string().min(1).max(40), reason: z.string().max(300).optional() }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const r = (await productReviews(p.data.slug, true)).find((x) => x.id === p.data.id);
  if (!r) return NextResponse.json({ error: "Review not found" }, { status: 404 });
  await updateReview(p.data.slug, p.data.id, { status: "pending", reported: (r.reported ?? 0) + 1 });
  console.warn("[review-report]", p.data.slug, p.data.id, p.data.reason ?? "");
  return NextResponse.json({ ok: true });
}
