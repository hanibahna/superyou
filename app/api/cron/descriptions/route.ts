import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";

// Every 10 minutes until done: Claude writes descriptions for in-stock NeoVitale products whose text is thin
// (one shared text per product, all shades and sizes), 10 products per call. Drafts Claude marks "check", or that
// use a medical-sounding word, are held in Admin → Products → Descriptions for a person; the rest go live.
// Runs on the server, so it no longer stops when a browser tab closes. Stops by itself when nothing is left.
export const maxDuration = 300;

const RISKY = /\b(treats?|treating|cures?|cured|heals?|healing|prevents?|eliminat\w*|clinically|guarantee\w*|disease|eczema|psoriasis|infection|medical|therap\w*|diagnos\w*)\b/i;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  const d = await import("@/lib/describe");
  const started = Date.now();
  let written = 0, approved = 0, held = 0, batches = 0;
  const errors: string[] = [];
  // First, drafts already written by the earlier run and still waiting: the safe ones go live, the rest stay held.
  const waiting = (await d.candidates(2000, { grouped: true, inStock: true, neo: true })).filter((x) => x.draft && !x.draft.note);
  const safe = waiting.filter((x) => !RISKY.test(`${x.draft!.description} ${x.draft!.howToUse}`));
  for (let i = 0; i < safe.length; i += 200) approved += await d.approve(safe.slice(i, i + 200).map((x) => ({ id: x.id, ids: x.ids, description: x.draft!.description, howToUse: x.draft!.howToUse })));
  const risky = waiting.filter((x) => RISKY.test(`${x.draft!.description} ${x.draft!.howToUse}`));
  if (risky.length) { held += risky.length; await db.cmd(["HSET", "desc:drafts", ...risky.flatMap((x) => [x.id, JSON.stringify({ ...x.draft, note: "check" })])]); }
  // Three rounds of 10 fit comfortably in one run (each Claude call takes about a minute).
  while (batches < 3 && Date.now() - started < 170_000) {
    const items = await d.candidates(10, { grouped: true, inStock: true, fresh: true, neo: true });
    if (!items.length) break;
    batches++;
    try {
      written += await d.writeDrafts(items.map((x) => x.id), true);
    } catch (e) {
      errors.push((e as Error).message);
      break;
    }
    // Read back this round's drafts: safe ones are approved (on every shade/size), the rest stay held.
    const raw = await db.cmd<string[] | Record<string, string>>(["HMGET", "desc:drafts", ...items.map((x) => x.id)]).catch(() => null);
    const vals = Array.isArray(raw) ? raw : items.map((x) => (raw as Record<string, string> | null)?.[x.id] ?? null);
    const ok: { id: string; ids: string[]; description: string; howToUse: string }[] = [];
    const flag: { id: string; description: string; howToUse: string }[] = [];
    items.forEach((x, i) => {
      const v = vals[i];
      // No draft came back (Claude didn't know it): hold it for a person, so it isn't picked again every run.
      if (!v) { held++; flag.push({ id: x.id, description: x.current || `${x.brand} ${x.name}`, howToUse: "" }); return; }
      const dr = JSON.parse(v) as { description: string; howToUse: string; note?: string };
      if (dr.note || RISKY.test(`${dr.description} ${dr.howToUse}`)) { held++; if (!dr.note) flag.push({ id: x.id, description: dr.description, howToUse: dr.howToUse }); }
      else ok.push({ id: x.id, ids: x.ids, description: dr.description, howToUse: dr.howToUse });
    });
    if (ok.length) approved += await d.approve(ok);
    // A draft held for a medical-sounding word gets the "check" mark so it shows up for review.
    if (flag.length) await db.cmd(["HSET", "desc:drafts", ...flag.flatMap((f) => [f.id, JSON.stringify({ ...f, at: new Date().toISOString(), note: "check" })])]);
  }
  // A running tally for Admin (and for checking progress).
  const tally = await db.cmd<number[]>(["HINCRBY", "desc:auto", "approved", approved]).catch(() => null);
  if (held) await db.cmd(["HINCRBY", "desc:auto", "held", held]).catch(() => null);
  const out = { batches, written, approved, held, totalApproved: tally, errors, done: batches === 0 };
  console.log("descriptions cron", JSON.stringify(out));
  return NextResponse.json(out);
}
