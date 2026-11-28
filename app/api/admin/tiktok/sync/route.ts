import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { syncTikTok } from "@/lib/tiktok";

export const maxDuration = 120;
export async function POST() {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  return NextResponse.json(await syncTikTok());
}
