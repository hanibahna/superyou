import { db } from "@/lib/db";

// Watchdog for the nightly price check: a call that gets cut off leaves the run half-done.
// Cheap enough to call from busy routes: one Redis SET NX per 5 minutes, then a GET.
export async function kickPriceCheck(origin: string) {
  const ok = await db.cmd<string | null>(["SET", "pm:kick", "1", "NX", "EX", 300]).catch(() => null);
  if (!ok) return;
  const raw = await db.cmd<string | null>(["GET", "pm:state"]).catch(() => null);
  if (!raw) return;
  const s = JSON.parse(raw) as { startedAt: string; updatedAt?: string };
  if (Date.now() - Date.parse(s.updatedAt ?? s.startedAt) < 8 * 60_000) return; // still moving
  const secret = process.env.CRON_SECRET;
  console.log("[price-match] watchdog: resuming a stalled run");
  await fetch(`${origin}/api/cron/price-match/?resume=1`, { headers: secret ? { authorization: `Bearer ${secret}` } : {}, cache: "no-store" }).catch((e) => console.error("[price-match kick]", e));
}
