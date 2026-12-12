import "server-only";
import { db } from "@/lib/db";
import { DESC_APPROVED, getIndex, getProductsDetailed, saveProducts } from "@/lib/catalog";
import { listOrders } from "@/lib/orders";

// Admin → Products → Descriptions: Claude drafts a real description and "how to use" for the best sellers whose
// text is thin; a person reads, edits and approves each one before it goes on the site.
const DRAFTS = "desc:drafts";
export type Draft = { description: string; howToUse: string; at: string; note?: string };

/** Best sellers first (units in recent orders), then shop favourites; only products whose description is thin. */
export async function candidates(limit = 200, opts: { emptyOnly?: boolean; grouped?: boolean; inStock?: boolean; fresh?: boolean; neo?: boolean } = {}) {
  const idx = await getIndex();
  const units = new Map<string, number>();
  for (let off = 0; off < 2000; off += 200) {
    const { orders } = await listOrders(off, 200).catch(() => ({ orders: [] as Awaited<ReturnType<typeof listOrders>>["orders"] }));
    if (!orders.length) break;
    for (const o of orders) for (const l of o.lines ?? []) units.set(l.productId, (units.get(l.productId) ?? 0) + (l.qty ?? 1));
  }
  // neo: only the NeoVitale-sourced catalogue, minus items kept out in Admin → Products → NeoVitale removals.
  const neoOut = opts.neo ? new Set(await (await import("@/lib/neo-sync")).excludedIds()) : null;
  const live = idx.all.filter((p) => p.status === "active" && (!opts.inStock || p.inStock) && (!neoOut || (p.source === "neovitale.com" && !neoOut.has((p.sku ?? "").split("-").pop() ?? ""))));
  const ranked = [...live].sort((a, b) => (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0) || Number((b.tags ?? []).includes("favorite" as never)) - Number((a.tags ?? []).includes("favorite" as never)) || Number(b.inStock) - Number(a.inStock));
  const [approved, drafts] = await Promise.all([db.cmd<string[]>(["HKEYS", DESC_APPROVED]).catch(() => []), db.cmd<Record<string, string> | string[]>(["HGETALL", DRAFTS]).catch(() => null)]);
  const done = new Set(approved ?? []);
  const draftMap = toMap(drafts);
  // Grouped: one entry per product (its shades and sizes share the text), listing every variant id.
  const gkey = (p: { id: string; group?: string; brand: string; name: string }) => opts.grouped ? (p.group || `${p.brand}|${p.name}`).toLowerCase() : p.id;
  const members = new Map<string, string[]>();
  if (opts.grouped) for (const p of live) if (!done.has(p.id)) { const k = gkey(p); members.set(k, [...(members.get(k) ?? []), p.id]); }
  const seen = new Set<string>();
  const out: { id: string; ids: string[]; brand: string; name: string; sold: number; current: string; draft: Draft | null }[] = [];
  for (let i = 0; i < ranked.length && out.length < limit; i += 100) {
    const chunk = ranked.slice(i, i + 100).filter((p) => !done.has(p.id) && !seen.has(gkey(p)));
    for (const p of await getProductsDetailed(chunk.map((x) => x.id))) {
      if (out.length >= limit) break;
      const k = gkey(p);
      if (seen.has(k)) continue;
      if (opts.fresh && draftMap[p.id]) continue; // waiting drafts (e.g. held for review) do not take a slot
      const text = (p.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (text.length >= 400 && !draftMap[p.id]) continue; // already a real description
      if (opts.emptyOnly && text.length > 40 && !draftMap[p.id]) continue; // first pass: products with (almost) no text
      seen.add(k);
      const ids = opts.grouped ? members.get(k) ?? [p.id] : [p.id];
      out.push({ id: p.id, ids, brand: p.brand, name: opts.grouped ? p.name + (ids.length > 1 ? ` (${ids.length} shades/sizes)` : p.variant ? ` · ${p.variant}` : "") : p.name + (p.variant ? ` · ${p.variant}` : ""), sold: units.get(p.id) ?? 0, current: text.slice(0, 600), draft: draftMap[p.id] ? (JSON.parse(draftMap[p.id]) as Draft) : null });
    }
  }
  return out;
}

const toMap = (v: Record<string, string> | string[] | null): Record<string, string> =>
  !v ? {} : Array.isArray(v) ? Object.fromEntries(v.flatMap((_, i, a) => (i % 2 ? [] : [[a[i], a[i + 1]]]))) : v;

/** Drafts for up to 10 products in one Claude call. */
export async function writeDrafts(ids: string[], shared = false) {
  const key = await (await import("@/lib/extras")).anthropicKey();
  if (!key) throw new Error("No Claude API key set (Admin → Settings)");
  const prods = await getProductsDetailed(ids.slice(0, 10));
  const input = prods.map((p) => ({ id: p.id, brand: p.brand, name: p.name, variant: p.variant ?? "", size: p.size ?? "", category: p.category, current: (p.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 800), ingredients: (p.ingredients ?? "").slice(0, 400) }));
  const prompt = `You write product descriptions for SuperYou, an online beauty, parapharmacy and supplements shop in Lebanon that sells original brand products.
For each product below write:
- description: 80-140 words, plain friendly English, in 2 short paragraphs. Say what it is, who it suits (skin/hair type, age, concern), its texture or format, and what makes it worth buying. Use the brand's own well-known claims only in soft words ("helps", "can", "designed to").
- howToUse: 1-3 short sentences.
Strict rules:
- Use ONLY facts you are confident about for this exact product (from its name, the current text, the listed ingredients, or the brand's well-known published information). If unsure about a detail (an ingredient, a percentage, a size), leave it out. Never invent ingredients, percentages, awards, studies or results.
- No medical claims: never "treats", "cures", "heals", "prevents", "eliminates", "clinically proven" unless that exact phrase is in the current text. Supplements: no disease claims at all.
- Write for shoppers only. Never address the shop staff or talk about the listing itself: no "we don't have details", "based on its name", "as the name suggests", "according to the product text", "listed under", "before publishing", "this is a food item". If the product category looks wrong for the product (a biscuit filed under skincare), describe the real product.
- When the current text has real facts (ingredients, size, use, benefits), keep them and write them better; do not drop them.
- Do not mention other shops, prices, delivery or discounts. No emojis, no headings, no bullet lists, no exclamation marks.
- For a kit or set, name what is inside (as in the current text) and who it suits.${shared ? "\n- Each text is shared by every shade and size of that product: do not name a specific shade, colour code or size." : ""}
- If you don't know the product at all, base it only on the name and current text and keep it short (40-60 words); set "note" to "check".

Products (JSON): ${JSON.stringify(input)}

Reply with JSON only: {"items":[{"id":"","description":"","howToUse":"","note":""}]}`;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_STUDIO_MODEL || "claude-sonnet-5-5", max_tokens: 6000, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(240_000),
  });
  if (!r.ok) throw new Error(`Claude couldn't write the drafts (${r.status})`);
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  const m = (j.content?.find((c) => c.type === "text")?.text ?? "").match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude didn't return drafts, try again");
  const items = (JSON.parse(m[0]) as { items?: { id: string; description?: string; howToUse?: string; note?: string }[] }).items ?? [];
  const known = new Set(prods.map((p) => p.id));
  const at = new Date().toISOString();
  const rows = items.filter((x) => known.has(x.id) && (x.description ?? "").trim().length > 30)
    .flatMap((x) => [x.id, JSON.stringify({ description: x.description!.trim().slice(0, 2000), howToUse: (x.howToUse ?? "").trim().slice(0, 600), at, ...(x.note ? { note: x.note.slice(0, 40) } : {}) } satisfies Draft)]);
  if (rows.length) await db.cmd(["HSET", DRAFTS, ...rows]);
  return rows.length / 2;
}

/** Approve: the text goes on the product page (and stays there through supplier syncs). */
export async function approve(list: { id: string; ids?: string[]; description: string; howToUse: string }[]) {
  // A shared text goes on every shade/size listed with it.
  const expanded = list.flatMap((x) => [...new Set([x.id, ...(x.ids ?? [])])].map((id) => ({ ...x, id })));
  const prods = await getProductsDetailed(expanded.map((x) => x.id));
  const byId = new Map(expanded.map((x) => [x.id, x]));
  const updated = prods.map((p) => ({ ...p, description: byId.get(p.id)!.description, howToUse: byId.get(p.id)!.howToUse || p.howToUse }));
  if (!updated.length) return 0;
  await saveProducts(updated);
  await db.pipeline([
    ["HSET", DESC_APPROVED, ...updated.flatMap((p) => [p.id, JSON.stringify({ description: p.description, howToUse: p.howToUse, at: new Date().toISOString() })])],
    ["HDEL", DRAFTS, ...list.map((x) => x.id)],
  ]);
  return updated.length;
}

export async function discard(ids: string[]) {
  if (ids.length) await db.cmd(["HDEL", DRAFTS, ...ids]);
}

/** Edit a draft before approval (still not on the site); a reviewed draft loses its "check" flag. */
export async function saveDrafts(list: { id: string; description: string; howToUse: string }[]) {
  if (!list.length) return 0;
  const at = new Date().toISOString();
  await db.cmd(["HSET", DRAFTS, ...list.flatMap((x) => [x.id, JSON.stringify({ description: x.description.trim(), howToUse: x.howToUse.trim(), at } satisfies Draft)])]);
  return list.length;
}
