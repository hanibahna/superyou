import { NextResponse, type NextRequest } from "next/server";
import { adminGuard } from "@/lib/admin-auth";
import { connectTikTok, syncTikTok } from "@/lib/tiktok";

// TikTok sends the admin back here after they approve; the videos are pulled in straight away.
export async function GET(req: NextRequest) {
  const denied = await adminGuard("marketing");
  if (denied) return denied;
  const back = (q: string) => { const r = NextResponse.redirect(new URL(`/admin/videos/?tiktok=${q}`, req.url)); r.cookies.delete("tt_state"); return r; };
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return back(encodeURIComponent(p.get("error_description") || p.get("error") || "cancelled"));
  if (!p.get("state") || p.get("state") !== req.cookies.get("tt_state")?.value) return back("state");
  try {
    await connectTikTok(p.get("code") ?? "");
    await syncTikTok();
    return back("connected");
  } catch (e) {
    return back(encodeURIComponent((e as Error).message));
  }
}
