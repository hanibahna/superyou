import { NextResponse } from "next/server";
import { adminGuard } from "@/lib/admin-auth";

// Admin → Growth → Tools: SuperScan usage and free-samples codes.
export async function GET() {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  return NextResponse.json(await (await import("@/lib/scan-stats")).scanStats());
}
