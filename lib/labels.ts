// Product labels (Admin → Catalog → Product labels): up to 4 stickers on a product photo, one per corner.
// A rule says what the label looks like, which corner, and which products it applies to (all, brands,
// product lines, categories, collections, tags or single products). "Discount" labels follow the sale
// (-{pct}%) and only show when the product is on sale. Client-safe: no server imports.

import { z } from "zod";

export type Corner = "tl" | "tr" | "bl" | "br";
export type LabelScope = "all" | "brand" | "line" | "category" | "collection" | "tag" | "product";

export type LabelRule = {
  id: string;
  name: string; // admin only
  enabled: boolean;
  kind: "discount" | "text"; // discount = shows only on sale, {pct} = % off
  text: string; // e.g. "-{pct}%", "NEW", "Gift idea"
  corner: Corner;
  bg: string; // background colour
  fg: string; // text colour
  shape: "square" | "pill";
  scope: LabelScope;
  values: string[]; // brands / "Brand: words" lines / category slugs / collection keys / tags / SKUs or slugs
  minPct: number; // discount labels: only from this % off
  startsAt: string; // optional ISO date
  endsAt: string;
};

export type Labels = { enabled: boolean; rules: LabelRule[] };

/** What the shop needs to draw a label (no product lists). */
export type PublicLabel = Pick<LabelRule, "id" | "kind" | "text" | "corner" | "bg" | "fg" | "shape" | "minPct">;

export const CORNERS: { id: Corner; label: string }[] = [
  { id: "tl", label: "Top left" },
  { id: "tr", label: "Top right" },
  { id: "bl", label: "Bottom left" },
  { id: "br", label: "Bottom right" },
];

export const SCOPES: { id: LabelScope; label: string; hint: string }[] = [
  { id: "all", label: "All products", hint: "" },
  { id: "brand", label: "Brands", hint: "Brand names, e.g. La Roche-Posay" },
  { id: "line", label: "Product lines", hint: "Brand: words in the name, e.g. La Roche-Posay: Effaclar" },
  { id: "category", label: "Categories", hint: "Category, e.g. skincare" },
  { id: "collection", label: "Collections", hint: "Menu collection keys, e.g. vichy/Medical-Make-Up" },
  { id: "tag", label: "Tags", hint: "new, deal, mega, favorite, bundle, half" },
  { id: "product", label: "Single products", hint: "SKU or product link name (slug)" },
];

export const defaultLabels: Labels = {
  enabled: true,
  rules: [
    { id: "discount", name: "Discount", enabled: true, kind: "discount", text: "-{pct}%", corner: "tr", bg: "#111111", fg: "#ffffff", shape: "square", scope: "all", values: [], minPct: 5, startsAt: "", endsAt: "" },
    { id: "new", name: "New arrivals", enabled: true, kind: "text", text: "NEW", corner: "tl", bg: "#e7d3ee", fg: "#3b1f47", shape: "square", scope: "tag", values: ["new"], minPct: 0, startsAt: "", endsAt: "" },
  ],
};

const color = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Colours are written like #111111");
export const labelsSchema = z.object({
  enabled: z.boolean(),
  rules: z.array(z.object({
    id: z.string().trim().min(1).max(40),
    name: z.string().trim().max(80),
    enabled: z.boolean(),
    kind: z.enum(["discount", "text"]),
    text: z.string().trim().min(1, "Every label needs its words").max(24, "Keep labels short: 24 characters at most"),
    corner: z.enum(["tl", "tr", "bl", "br"]),
    bg: color,
    fg: color,
    shape: z.enum(["square", "pill"]),
    scope: z.enum(["all", "brand", "line", "category", "collection", "tag", "product"]),
    values: z.array(z.string().trim().min(1).max(160)).max(2000),
    minPct: z.number().min(0).max(95),
    startsAt: z.string().max(40),
    endsAt: z.string().max(40),
  })).max(60),
});

export const withLabelDefaults = (v: Partial<Labels> | null | undefined): Labels => ({ enabled: v?.enabled ?? defaultLabels.enabled, rules: v?.rules ?? defaultLabels.rules });

type LabelProduct = { id: string; sku?: string; slug: string; brand: string; name: string; category: string; tags?: readonly string[]; collections?: string[] };

const lc = (s: string) => s.trim().toLowerCase();

/** Product line written "Brand: words": same brand and every word in the product's name. */
export function inLine(p: { brand: string; name: string }, line: string) {
  const [brand, words = ""] = line.split(":").map(lc);
  if (!brand || brand !== lc(p.brand)) return false;
  const n = ` ${lc(p.name)} `;
  const ws = words.split(/\s+/).filter(Boolean);
  return ws.length > 0 && ws.every((w) => n.includes(` ${w}`));
}

/** Is the rule on now, and does it apply to this product? */
export function labelApplies(r: LabelRule, p: LabelProduct, now = Date.now()) {
  if (!r.enabled) return false;
  if (r.startsAt && Date.parse(r.startsAt) > now) return false;
  if (r.endsAt && Date.parse(r.endsAt) < now) return false;
  const vals = r.values.map(lc);
  switch (r.scope) {
    case "all": return true;
    case "brand": return vals.includes(lc(p.brand));
    case "line": return r.values.some((l) => inLine(p, l));
    case "category": return vals.includes(lc(p.category));
    case "collection": return (p.collections ?? []).some((c) => vals.includes(lc(c)));
    case "tag": return (p.tags ?? []).some((t) => vals.includes(lc(t)));
    case "product": return vals.includes(lc(p.sku ?? "")) || vals.includes(lc(p.slug)) || vals.includes(lc(p.id));
  }
}

/** The ids of the rules that apply to a product, in the admin's order. */
export const labelIds = (cfg: Labels, p: LabelProduct, now = Date.now()) => (cfg.enabled ? cfg.rules.filter((r) => labelApplies(r, p, now)).map((r) => r.id) : []);

export type ShownLabel = { id: string; corner: Corner; text: string; bg: string; fg: string; shape: "square" | "pill"; discount?: boolean };

/** What to draw: the first matching label per corner (admin order), discount labels only on sale. */
export function resolveLabels(ids: string[] | undefined, rules: PublicLabel[] | undefined, pct: number | null | undefined): ShownLabel[] {
  const out = matchLabels(ids, rules, pct);
  // Every product on sale shows its "-X%" tag by default, even when labels are off or no discount label matches.
  if (pct && pct >= 1 && !out.some((l) => l.discount)) {
    const corner = (["tr", "tl", "br", "bl"] as Corner[]).find((c) => !out.some((l) => l.corner === c));
    if (corner) out.push({ id: "discount-default", corner, text: `-${Math.round(pct)}%`, bg: "#d23c3c", fg: "#ffffff", shape: "square", discount: true });
  }
  return out;
}

function matchLabels(ids: string[] | undefined, rules: PublicLabel[] | undefined, pct: number | null | undefined): ShownLabel[] {
  if (!ids?.length || !rules?.length) return [];
  const set = new Set(ids);
  const used = new Set<Corner>();
  const out: ShownLabel[] = [];
  for (const r of rules) {
    if (!set.has(r.id) || used.has(r.corner)) continue;
    if (r.kind === "discount" && (!pct || pct < Math.max(1, r.minPct))) continue;
    out.push({ id: r.id, corner: r.corner, text: r.kind === "discount" ? r.text.replace("{pct}", String(Math.round(pct!))) : r.text, bg: r.bg, fg: r.fg, shape: r.shape, discount: r.kind === "discount" });
    used.add(r.corner);
    if (out.length === 4) break;
  }
  return out;
}

export const publicLabels = (cfg: Labels): PublicLabel[] | undefined =>
  cfg.enabled ? cfg.rules.filter((r) => r.enabled).map(({ id, kind, text, corner, bg, fg, shape, minPct }) => ({ id, kind, text, corner, bg, fg, shape, minPct })) : undefined;
