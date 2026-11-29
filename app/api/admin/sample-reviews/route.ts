import { NextResponse, type NextRequest } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { getGrowth } from "@/lib/growth-store";
import { sampleReviews } from "@/lib/sample-reviews";

// Signed-in staff only: sample reviews for one product, when the test switch is on (Admin › Growth › Reviews).
export async function GET(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  if (!(await getGrowth()).reviews.samples) return NextResponse.json({ reviews: [] });
  const slug = (req.nextUrl.searchParams.get("slug") ?? "").slice(0, 200);
  const l = req.nextUrl.searchParams.get("lang");
  return NextResponse.json({ reviews: slug ? sampleReviews(slug, l === "ar" || l === "fr" ? l : "en") : [] }, { headers: { "Cache-Control": "private, no-store" } });
}
