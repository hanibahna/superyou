import "server-only";

// "Featured" order for product lists. Best sellers come first as soon as there are orders;
// until then (and as tie-breakers) hand-picked favourites, the brands shoppers in Lebanon ask
// for most, and products that many shops carry. A final pass stops one brand filling a row.

/** Well-known brands, most asked-for first. Edit freely; brands not listed come after. */
const BRANDS = [
  "La Roche-Posay", "CeraVe", "Vichy", "Avène", "Bioderma", "Eucerin", "The Ordinary", "Uriage", "SVR", "ISDIN",
  "SkinCeuticals", "Nuxe", "Mustela", "Ducray", "Klorane", "Kérastase", "L'Oréal Paris", "Maybelline New York", "Garnier", "Nivea",
  "Neutrogena", "Filorga", "Caudalie", "Cetaphil", "Sesderma", "Noreva", "A-Derma", "Phyto", "Rene Furterer", "Essence",
  "Rimmel London", "Bourjois Paris", "Max Factor", "Philips Avent", "Chicco", "Tommee Tippee", "Beesline", "Apivita", "Lierac", "Cosrx",
].map((b) => b.toLowerCase());
const brandRank = (b: string) => { const i = BRANDS.indexOf(b.toLowerCase()); return i < 0 ? BRANDS.length : i; };

let sales: { at: number; units: Map<string, number> } | null = null;
/** Units sold per product over the latest 300 orders, kept for 10 minutes. */
export async function soldUnits(): Promise<Map<string, number>> {
  if (sales && Date.now() - sales.at < 600_000) return sales.units;
  const units = new Map<string, number>();
  try {
    const { listOrders } = await import("@/lib/orders");
    const { orders } = await listOrders(0, 300);
    for (const o of orders) if (o.status !== "cancelled") for (const l of o.lines) if (!l.gift) units.set(l.productId, (units.get(l.productId) ?? 0) + l.qty);
  } catch { /* no orders yet */ }
  sales = { at: Date.now(), units };
  return units;
}

type Rankable = { id: string; brand: string; name: string; inStock: boolean; tags: string[]; shops?: unknown[] };

export function featured<T extends Rankable>(cards: T[], units: Map<string, number>): T[] {
  const sorted = [...cards].sort((a, b) =>
    Number(b.inStock) - Number(a.inStock)
    || (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0)
    || Number(b.tags.includes("favorite")) - Number(a.tags.includes("favorite"))
    || brandRank(a.brand) - brandRank(b.brand)
    || (b.shops?.length ?? 0) - (a.shops?.length ?? 0)
    || a.name.localeCompare(b.name));
  // Mix brands: deal the in-stock products out brand by brand (each brand keeps its own order),
  // so the first rows show the top products of many brands instead of forty from one.
  const live = sorted.filter((c) => c.inStock), rest = sorted.filter((c) => !c.inStock);
  const byBrand = new Map<string, T[]>();
  for (const c of live) (byBrand.get(c.brand) ?? byBrand.set(c.brand, []).get(c.brand)!).push(c);
  if (byBrand.size < 2) return sorted;
  const queues = [...byBrand.values()];
  const out: T[] = [];
  while (out.length < live.length) {
    // Bigger, better-known brands get two products per round, the rest one.
    for (const q of queues) { const take = Math.min(q.length, brandRank(q[0]?.brand ?? "") < 12 ? 2 : 1); for (let k = 0; k < take; k++) out.push(q.shift()!); }
  }
  return [...out, ...rest];
}
