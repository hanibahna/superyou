import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { disconnectTikTok } from "@/lib/tiktok";

// Forgets the TikTok sign-in. Videos already in the library stay.
export async function POST() {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  await disconnectTikTok();
  return NextResponse.json({ ok: true });
}
