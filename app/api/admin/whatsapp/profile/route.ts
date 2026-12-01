import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { readAll, requestName, saveProfile, saveWelcome, setPicture, waReady } from "@/lib/wa-profile";

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  if (!waReady()) return NextResponse.json({ error: "WhatsApp (Meta Cloud API) isn't connected" }, { status: 400 });
  return NextResponse.json(await readAll());
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("profile"), about: z.string().max(139), description: z.string().max(512), email: z.string().max(128), address: z.string().max(256), websites: z.array(z.string().url().max(256)).max(2), vertical: z.string().max(32) }),
  z.object({ action: z.literal("picture"), url: z.string().min(1).max(1000) }),
  z.object({ action: z.literal("name"), name: z.string().min(3).max(60) }),
  z.object({ action: z.literal("test"), phone: z.string().min(7).max(20) }),
  z.object({ action: z.literal("welcome"), enabled: z.boolean(), text: z.string().max(4000), prompts: z.array(z.string().max(80)).max(4) }),
]);

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  if (!waReady()) return NextResponse.json({ error: "WhatsApp (Meta Cloud API) isn't connected" }, { status: 400 });
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Check the fields" }, { status: 400 });
  try {
    const d = p.data;
    if (d.action === "profile") { const { action: _a, ...rest } = d; await saveProfile(rest); }
    if (d.action === "picture") await setPicture(new URL(d.url, req.nextUrl.origin).toString());
    if (d.action === "name") await requestName(d.name);
    if (d.action === "test") {
      const { getWelcome } = await import("@/lib/wa-profile");
      const { sendText } = await import("@/lib/whatsapp");
      const r = await sendText(d.phone, (await getWelcome()).text, "welcome-test");
      if (r.error) throw new Error(r.error);
      return NextResponse.json({ ok: true, id: r.id });
    }
    if (d.action === "welcome") { const { action: _a, ...rest } = d; await saveWelcome(rest); }
    return NextResponse.json({ ok: true, ...(await readAll()) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
