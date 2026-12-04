import { db } from "@/lib/db";

// How many people use SuperScan (completed scans), and how many asked for the free-samples code.
const day = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Beirut" });

export async function countScan() {
  const k = `scan:day:${day()}`;
  await db.pipeline([["INCR", "scan:count"], ["INCR", k], ["EXPIRE", k, 120 * 86400]]);
}
export async function countClaim() {
  const k = `scan:claims:${day()}`;
  await db.pipeline([["INCR", "scan:claims"], ["INCR", k], ["EXPIRE", k, 120 * 86400]]);
}
export async function scanTotal() {
  return Number((await db.cmd<string | null>(["GET", "scan:count"]).catch(() => null)) ?? 0);
}
export async function scanStats() {
  const days = Array.from({ length: 30 }, (_, i) => day(new Date(Date.now() - i * 86400_000)));
  const r = await db.pipeline([["GET", "scan:count"], ["GET", "scan:claims"], ...days.map((d) => ["GET", `scan:day:${d}`]), ...days.map((d) => ["GET", `scan:claims:${d}`])]);
  const n = (x: unknown) => Number(x ?? 0) || 0;
  const scans = days.map((d, i) => ({ day: d, scans: n(r[2 + i]), claims: n(r[2 + days.length + i]) }));
  return { total: n(r[0]), claims: n(r[1]), today: scans[0].scans, last30: scans.reduce((a, x) => a + x.scans, 0), days: scans.reverse() };
}
