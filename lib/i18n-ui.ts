import "server-only";

import KEYS from "./i18n-ui-keys.json";
import type { Lang } from "@/lib/i18n";

// Interface text that has no hand-written French/Arabic in the dictionary yet. It is translated once
// by the shop's translator, saved, and can be corrected in Admin › Languages & translations.
// The list is rebuilt with `python3 scripts/i18n-keys.py` when new interface text is added.
let memo: Partial<Record<Lang, { at: number; map: Record<string, string> }>> = {};

export async function uiExtra(lang: Lang): Promise<Record<string, string>> {
  if (lang === "en") return {};
  const hit = memo[lang];
  if (hit && Date.now() - hit.at < 300_000) return hit.map;
  const { translateMany } = await import("@/lib/translate");
  const got = await translateMany(KEYS as string[], lang).catch(() => new Map<string, string>());
  const map: Record<string, string> = {};
  for (const k of KEYS as string[]) { const v = got.get(k); if (v && v !== k) map[k] = v; }
  // Keep it only once most of it is there, so a first, half-translated load is not kept for 5 minutes.
  if (Object.keys(map).length > (KEYS as string[]).length * 0.9) memo[lang] = { at: Date.now(), map };
  return map;
}
