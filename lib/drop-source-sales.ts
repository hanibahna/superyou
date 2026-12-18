import "server-only";

// One-time clean-up (owner, 18 Dec 2026): products imported from other shops' catalogues carried those shops'
// crossed-out "was" prices and sale tags. They are not prices SuperYou charged, and the owner could not change
// them in bulk. Remove them once; from now on strike-through prices come only from Admin → Promotions.
// Products added by hand (no source, or "manual") keep whatever compare-at price the owner set.

import { db } from "@/lib/db";
import { getIndex, getProductsDetailed, saveProducts } from "@/lib/catalog";

const FLAG = "mig:drop-source-sales:v1";
const SALE_TAGS = new Set(["deal", "mega", "half"]);
const g = globalThis as unknown as { __dss?: Promise<number> | number };

const imported = (source?: string) => !!source && source.toLowerCase() !== "manual";

export async function dropSourceSalesOnce(): Promise<number> {
  // Not while pages are pre-rendered at build time: it runs on the live site.
  if (process.env.NEXT_PHASE === "phase-production-build") return 0;
  if (typeof g.__dss === "number") return g.__dss;
  if (g.__dss) return g.__dss;
  g.__dss = (async () => {
    // Only one server runs it; the flag is set after the work so a crash mid-way runs it again.
    if (await db.cmd<string | null>(["GET", FLAG])) return 0;
    // Another server is on it: check again on a later request (this one is not marked done).
    if ((await db.cmd<string | null>(["SET", `${FLAG}:lock`, "1", "NX", "EX", "120"])) !== "OK") return -1;
    const idx = await getIndex();
    const ids = idx.all.filter((p) => imported(p.source) && ((p.compareAt ?? 0) > 0 || p.tags?.some((t) => SALE_TAGS.has(t)))).map((p) => p.id);
    let done = 0;
    for (let i = 0; i < ids.length; i += 200) {
      const batch = (await getProductsDetailed(ids.slice(i, i + 200))).map((p) => ({ ...p, compareAt: undefined, tags: p.tags.filter((t) => !SALE_TAGS.has(t)) }));
      await saveProducts(batch);
      done += batch.length;
    }
    await db.cmd(["SET", FLAG, JSON.stringify({ at: new Date().toISOString(), products: done })]);
    console.log(`[drop-source-sales] cleared supplier "was" prices on ${done} products`);
    return done;
  })().then((n) => (n < 0 ? ((g.__dss = undefined), 0) : (g.__dss = n)), async (e) => { g.__dss = undefined; console.error("[drop-source-sales]", e); await db.cmd(["DEL", `${FLAG}:lock`]).catch(() => 0); return 0; });
  return g.__dss;
}
