import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentAdmin } from "@/lib/admin-auth";
import { audit } from "@/lib/admin-session";
import { limited } from "@/lib/ratelimit";
import { getAiOn, setAiOn } from "@/lib/admin-ai-flag";
import { can } from "@/lib/roles";

export const maxDuration = 300;

// Admin AI assistant: plan (nothing saved) → apply (after the admin proceeds) → undo (last 3).
export async function GET() {
  const me = await currentAdmin();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ on: await getAiOn(), undo: await (await import("@/lib/admin-ai")).undoList() });
}

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("plan"), message: z.string().trim().min(2).max(2000), path: z.string().max(200), scope: z.enum(["page", "all"]), history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) })).max(12).optional() }),
  z.object({ action: z.literal("apply"), planId: z.string().regex(/^[a-f0-9]{16}$/) }),
  z.object({ action: z.literal("undo"), force: z.boolean().optional() }),
  z.object({ action: z.literal("toggle"), enabled: z.boolean() }),
]);

export async function POST(req: NextRequest) {
  const me = await currentAdmin();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const tooMany = await limited(req, "adminai", 60);
  if (tooMany) return tooMany;
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please check your request" }, { status: 400 });
  if (b.data.action === "toggle") {
    if (!can(me.role, "settings")) return NextResponse.json({ error: "Only owners and managers can switch the AI assistant" }, { status: 403 });
    await setAiOn(b.data.enabled);
    await audit(me.name, `AI assistant switched ${b.data.enabled ? "on" : "off"}`).catch(() => {});
    return NextResponse.json({ ok: true, on: b.data.enabled });
  }
  if (b.data.action !== "undo" && !(await getAiOn())) return NextResponse.json({ error: "The AI assistant is switched off (Admin → Settings)" }, { status: 403 });
  const ai = await import("@/lib/admin-ai");
  try {
    if (b.data.action === "plan") {
      const p = await ai.plan({ message: b.data.message, path: b.data.path, scope: b.data.scope, role: me.role, history: b.data.history });
      const { pending, ...shown } = p;
      const planId = pending?.length ? await ai.storePlan(me.name, (p.understood || b.data.message).slice(0, 200), pending) : undefined;
      return NextResponse.json({ ...shown, planId });
    }
    if (b.data.action === "apply") {
      const r = await ai.applyPlan(b.data.planId, me.name, me.role);
      await audit(me.name, "AI assistant: applied changes", r.docs.join(", ")).catch(() => {});
      return NextResponse.json({ ok: true, ...r, undo: await ai.undoList() });
    }
    const r = await ai.undoLast(me.role, b.data.force);
    if ("undone" in r) await audit(me.name, "AI assistant: undo", r.undone ?? "").catch(() => {});
    return NextResponse.json({ ok: true, ...r, undo: await ai.undoList() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
