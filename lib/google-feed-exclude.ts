import "server-only";
import { db } from "@/lib/db";

// Products kept out of the Google Shopping feed only (they stay on the site): items Merchant Center
// rejects for healthcare policy (prescription-only, disease claims in the name, image overlays).
// Matched by SKU or by the exact feed title, case-insensitive.
const KEY = "feed:google:exclude";
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export async function googleExcluded(): Promise<string[]> {
  try {
    const raw = await db.cmd<string | null>(["GET", KEY]);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch { return []; }
}

export async function googleExcludedSet(): Promise<Set<string>> {
  return new Set((await googleExcluded()).map(norm));
}

export const isGoogleExcluded = (set: Set<string>, sku: string, title: string) => set.has(norm(sku)) || set.has(norm(title));

export async function updateGoogleExcluded(add: string[], remove: string[]): Promise<number> {
  const cur = new Map((await googleExcluded()).map((s) => [norm(s), s]));
  for (const s of add) if (s.trim()) cur.set(norm(s), s.trim());
  for (const s of remove) cur.delete(norm(s));
  const list = [...cur.values()];
  await db.cmd(["SET", KEY, JSON.stringify(list)]);
  return list.length;
}
