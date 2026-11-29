import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { limited } from "@/lib/ratelimit";
import { translateMany } from "@/lib/translate";

// Safety net for Arabic and French pages: the browser sends any text still showing in English and gets back
// what is already translated. New texts are translated in the background for the next look, up to a daily
// cap (so nobody can run up translation costs by sending junk).
const Body = z.object({ lang: z.enum(["fr", "ar"]), texts: z.array(z.string().min(2).max(1500)).min(1).max(80) });
const DAILY_NEW = 6000;

// Brand and product names stay as they are: the shop shows them in their original spelling everywhere.
const g = globalThis as unknown as { __trNames?: { at: number; set: Set<string> } };
async function names(): Promise<Set<string>> {
  if (g.__trNames && Date.now() - g.__trNames.at < 600_000) return g.__trNames.set;
  const { getAllProducts } = await import("@/lib/catalog");
  const { shortName } = await import("@/lib/data/catalog");
  const set = new Set<string>();
  const norm = (x: string) => x.replace(/\d+(?:[.,:]\d+)*/g, "#").replace(/\s+/g, " ").trim().toLowerCase();
  for (const p of await getAllProducts()) {
    set.add(norm(p.brand)); set.add(norm(p.name)); set.add(norm(shortName(p.brand, p.name))); set.add(norm(`${p.brand} ${p.name}`));
  }
  g.__trNames = { at: Date.now(), set };
  return set;
}
const isName = (set: Set<string>, t: string) => !/<\d/.test(t) && set.has(t.replace(/\{\d+\}|\d+(?:[.,:]\d+)*/g, "#").replace(/\s+/g, " ").trim().toLowerCase());

export async function POST(req: NextRequest) {
  const stop = await limited(req, "i18n", 240);
  if (stop) return stop;
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ map: {} }, { status: 400 });
  const { lang } = b.data;
  const set = await names().catch(() => new Set<string>());
  const keep = b.data.texts.filter((t) => isName(set, t));
  const texts = b.data.texts.filter((t) => !isName(set, t));
  const found = await translateMany(texts, lang, { lookupOnly: true });
  for (const t of keep) found.set(t, t);
  const missing = texts.filter((t) => !found.has(t) && /[A-Za-z]{2}/.test(t));
  if (missing.length) {
    const key = `tr:pub:${new Date().toISOString().slice(0, 10)}`;
    const n = await db.cmd<number>(["INCRBY", key, String(missing.length)]).catch(() => DAILY_NEW + 1);
    if (n === missing.length) await db.cmd(["EXPIRE", key, "90000"]).catch(() => {});
    if (n <= DAILY_NEW) await translateMany(missing, lang); // queued, answers on the next request
  }
  return NextResponse.json({ map: Object.fromEntries(found), pending: missing.length });
}
