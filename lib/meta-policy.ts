import "server-only";

import { readDoc, writeDoc } from "@/lib/site-store";
import { DEFAULT_POLICY, metaExclusion, type MetaPolicy } from "@/lib/meta-policy-rules";

export const getMetaPolicy = () => readDoc<MetaPolicy>("meta-policy", DEFAULT_POLICY, (v) => ({ off: v.off ?? [], allow: v.allow ?? [], block: v.block ?? [] }));
export async function saveMetaPolicy(v: MetaPolicy) {
  await writeDoc("meta-policy", v);
  // The catalog file Meta reads is rebuilt on its next fetch instead of waiting for the hourly refresh.
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/api/feeds/meta");
}

export type ExcludedRow = { slug: string; name: string; brand: string; image?: string; rule: string; match: string; variants: number; inStock: boolean };

/** Products kept out of the Meta catalog (Facebook, Instagram, WhatsApp), one row per product. */
export async function metaExcluded(policy?: MetaPolicy): Promise<{ rows: ExcludedRow[]; sent: number }> {
  const [{ liveProducts }, pol] = await Promise.all([import("@/lib/pricing"), policy ? Promise.resolve(policy) : getMetaPolicy()]);
  const live = await liveProducts();
  const rows = new Map<string, ExcludedRow>();
  const sent = new Set<string>();
  for (const p of live.list) {
    if (!p.image || !p.price) continue;
    const e = metaExclusion(p, pol);
    if (!e) { sent.add(p.slug); continue; }
    const r = rows.get(p.slug);
    if (r) { r.variants++; r.inStock ||= p.inStock; continue; }
    rows.set(p.slug, { slug: p.slug, name: p.name, brand: p.brand, image: p.image, rule: e.rule, match: e.match, variants: 1, inStock: p.inStock });
  }
  return { rows: [...rows.values()].sort((a, b) => a.rule.localeCompare(b.rule) || a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name)), sent: sent.size };
}
