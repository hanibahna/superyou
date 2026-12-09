// Native app: routine finder. Same as the website, with other shops shown as codes.
import { NextRequest, NextResponse } from "next/server";
import { POST as webPost } from "@/app/api/routine/route";
import { codeShops } from "@/lib/shop-codes";

export async function POST(req: NextRequest) {
  const res = await webPost(req);
  if (!res.ok) return res;
  const body = (await res.json()) as { steps?: { picks?: unknown[] }[] };
  body.steps = body.steps?.map((s) => ({ ...s, picks: s.picks?.map(codeShops) }));
  return NextResponse.json(body);
}
