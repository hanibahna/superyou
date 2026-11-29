import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard, currentAdmin } from "@/lib/admin-auth";
import { captureLive, createScenario, deleteScenario, diff, ensureStarted, livePack, summary, switchTo, undoSwitch, updateScenario } from "@/lib/pricing-scenarios";

export const maxDuration = 300;

async function view(by: string) {
  const s = await ensureStarted(by);
  const live = await livePack();
  const active = s.items.find((x) => x.id === s.active);
  return {
    active: s.active,
    // Changes made on the normal pricing pages since the live scenario was last saved.
    unsaved: active ? diff(active.pack, live, 12) : [],
    items: s.items.map((x) => ({ id: x.id, name: x.name, note: x.note, updatedAt: x.updatedAt, summary: summary(x.id === s.active ? live : x.pack), changes: x.id === s.active ? [] : diff(live, x.pack, 40), pack: x.pack })),
    history: s.history.map((h, i) => ({ i, at: h.at, by: h.by, from: s.items.find((x) => x.id === h.from)?.name ?? "—", to: s.items.find((x) => x.id === h.to)?.name ?? "—" })),
  };
}
const who = async () => { const u = await currentAdmin(); return u ? u.name : "Admin"; };

export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  return NextResponse.json(await view(await who()));
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().max(60), from: z.string().max(20) }),
  z.object({ action: z.literal("rename"), id: z.string().max(20), name: z.string().max(60).optional(), note: z.string().max(300).optional() }),
  z.object({ action: z.literal("edit"), id: z.string().max(20), pack: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal("delete"), id: z.string().max(20) }),
  z.object({ action: z.literal("switch"), id: z.string().max(20) }),
  z.object({ action: z.literal("capture") }),
  z.object({ action: z.literal("undo"), index: z.number().int().min(0).max(20) }),
]);

export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const by = await who();
  try {
    const a = b.data;
    if (a.action === "create") await createScenario(a.name, a.from === "live" ? "live" : a.from, by);
    else if (a.action === "rename") await updateScenario(a.id, { name: a.name, note: a.note });
    else if (a.action === "edit") await updateScenario(a.id, { pack: a.pack as unknown as Parameters<typeof updateScenario>[1]["pack"] });
    else if (a.action === "delete") await deleteScenario(a.id);
    else if (a.action === "switch") await switchTo(a.id, by);
    else if (a.action === "capture") await captureLive();
    else if (a.action === "undo") await undoSwitch(a.index, by);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not save" }, { status: 400 });
  }
  return NextResponse.json({ ok: true, ...(await view(by)) });
}
