import "server-only";
import { db, liveRead } from "@/lib/db";
import type { ProductLite } from "@/lib/data/catalog";
import { saveSeller, setOffer, type Seller } from "@/lib/market";

// First run of the marketplace copy: copy today's catalogue and store setup from the live shop
// (read-only), then add three clearly fake demo sellers with offers. Customer data (orders, carts,
// contacts, reviews, subscribers) is never copied.

const DOCS = ["settings", "collections", "taxonomy", "landing", "layout", "theme", "search", "videos", "labels", "services", "routine", "visibility", "extras:config", "pages", "menu", "faq"];

async function copyHash(key: string, count: number) {
  // Writes in batches under ~4 MB (the database takes at most 10 MB a request); a single entry over 8 MB is skipped.
  let cursor = "0", n = 0;
  do {
    const [next, flat] = await liveRead<[string, string[]]>(["HSCAN", key, cursor, "COUNT", count]);
    let batch: string[] = [], size = 0;
    for (let i = 0; i < (flat?.length ?? 0); i += 2) {
      const len = flat[i].length + flat[i + 1].length;
      if (len > 8_000_000) continue;
      if (size + len > 4_000_000 && batch.length) { await db.cmd(["HSET", key, ...batch]); batch = []; size = 0; }
      batch.push(flat[i], flat[i + 1]); size += len; n++;
    }
    if (batch.length) await db.cmd(["HSET", key, ...batch]);
    cursor = next ?? "0";
  } while (cursor !== "0");
  return n;
}

export async function cloneLive(): Promise<{ products: number; docs: string[] }> {
  const products = await copyHash("p:lite", 500);
  await copyHash("p:detail", 15);
  await db.cmd(["INCR", "p:ver"]);
  const vals = await liveRead<(string | null)[]>(["MGET", ...DOCS]);
  const docs: string[] = [];
  for (let i = 0; i < DOCS.length; i++) if (typeof vals?.[i] === "string") { await db.cmd(["SET", DOCS[i], vals[i]!, "NX"]); docs.push(DOCS[i]); }
  return { products, docs };
}

export const DEMO_SELLERS: (Seller & { cats: string[]; n: number })[] = [
  { id: "demo-pharma", slug: "demo-pharmacy-hamra", name: "Demo Pharmacy Hamra (test)", kind: "pharmacy", city: "Beirut", area: "Hamra", about: "Test seller for the marketplace demo. Not a real pharmacy.", phone: "", email: "", pickup: "Hamra (demo address)", rating: 4.7, ratings: 128, joined: "2026-12-17", status: "active", prepHours: 4, demo: true, terms: { returnDays: 14, warrantyMonths: 12 }, cats: ["skincare", "suncare", "health", "baby", "oral-care"], n: 32 },
  { id: "demo-beauty", slug: "demo-beauty-jounieh", name: "Demo Beauty Store Jounieh (test)", kind: "beauty", city: "Keserwan", area: "Jounieh", about: "Test seller for the marketplace demo. Not a real store.", phone: "", email: "", pickup: "Jounieh (demo address)", rating: 4.5, ratings: 74, joined: "2026-12-17", status: "active", prepHours: 6, demo: true, terms: { returnDays: 30, warrantyMonths: 0 }, cats: ["makeup", "fragrance", "hair", "body", "skincare", "nails"], n: 30 },
  { id: "demo-sport", slug: "demo-sports-nutrition-dbayeh", name: "Demo Sports Nutrition Dbayeh (test)", kind: "sports", city: "Metn", area: "Dbayeh", about: "Test seller for the marketplace demo. Not a real store.", phone: "", email: "", pickup: "Dbayeh (demo address)", rating: 4.8, ratings: 51, joined: "2026-12-17", status: "active", prepHours: 4, demo: true, cats: ["supplements", "health"], n: 30 },
];

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };

/** Adds the demo sellers and their offers (prices within −6% … +8% of SuperYou's). */
export async function seedDemoSellers(all: ProductLite[]) {
  // Well-known pharmacy brands first, then by reviews and price, so demo offers land on popular items
  // (and several sellers meet on the same products).
  const TOP = /la roche|cerave|vichy|av[eè]ne|bioderma|eucerin|uriage|nuxe|svr|isdin|filorga|caudalie|ducray|klorane|mustela|optimum|myprotein|biotech|maybelline|l.or[eé]al|essence|nyx|dior|chanel|lanc[oô]me|olaplex|moroccanoil/i;
  const score = (p: ProductLite) => (TOP.test(p.brand) ? 1000 : 0) + (p.reviewCount ?? 0) * 10 + Math.min(p.price, 60);
  const pool = all.filter((p) => p.status === "active" && p.inStock && p.price >= 5 && p.image).sort((a, b) => score(b) - score(a));
  let offers = 0;
  for (const { cats, n, ...s } of DEMO_SELLERS) {
    await saveSeller(s);
    const picks: ProductLite[] = [];
    const brands = new Map<string, number>();
    const byCat = cats.map((c) => pool.filter((p) => p.category === c));
    const at = cats.map(() => 0);
    // Round robin over the seller's categories.
    for (let guard = 0; picks.length < n && guard < 5000; guard++) {
      const ci = guard % cats.length;
      const list = byCat[ci];
      while (at[ci] < list.length) {
        const p = list[at[ci]++];
        if ((brands.get(p.brand) ?? 0) >= 4 || picks.includes(p)) continue;
        brands.set(p.brand, (brands.get(p.brand) ?? 0) + 1);
        picks.push(p);
        break;
      }
      if (byCat.every((l, i) => at[i] >= l.length)) break;
    }
    for (const p of picks) {
      const h = hash(`${s.id}:${p.id}`);
      const f = 0.94 + (h % 15) / 100; // 0.94 … 1.08
      const price = Math.max(1, Math.round(p.price * f * 2) / 2 - 0.01);
      await setOffer(p.id, { sellerId: s.id, price: +price.toFixed(2), stock: 2 + (h % 14), ...(s.kind === "pharmacy" ? { expiry: `2027-${String(3 + (h % 9)).padStart(2, "0")}` } : {}), updatedAt: new Date().toISOString(), priceSince: DEMO_SINCE() });
      offers++;
    }
  }
  return offers;
}

/** Removes the demo sellers and every offer they have (admin button). */
export async function removeDemoSellers() {
  const { allOffers } = await import("@/lib/market");
  const map = await allOffers();
  const ids = new Set(DEMO_SELLERS.map((s) => s.id));
  for (const [pid, list] of map) for (const o of list) if (ids.has(o.sellerId)) await setOffer(pid, { sellerId: o.sellerId, remove: true });
  for (const id of ids) await db.cmd(["HDEL", "mkt:sellers", id]);
}

/** Once: give the demo sellers that already exist their offer terms (14 days + 12-month warranty, 30 days). */
/** Demo prices count as set a month ago, so a seller deal can be tried on the test copy straight away. */
const DEMO_SINCE = () => new Date(Date.now() - 30 * 86_400_000).toISOString();

export async function upgradeDemo() {
  if ((await db.cmd<string | null>(["SET", "market:demo:v3", "1", "NX"])) === "OK") {
    const { allOffers } = await import("@/lib/market");
    const ids = new Set(DEMO_SELLERS.map((d) => d.id));
    for (const [pid, list] of await allOffers()) {
      if (!list.some((o) => ids.has(o.sellerId) && !o.priceSince)) continue;
      await db.cmd(["HSET", "mkt:offers", pid, JSON.stringify(list.map((o) => (ids.has(o.sellerId) && !o.priceSince ? { ...o, priceSince: DEMO_SINCE() } : o)))]);
    }
    (globalThis as unknown as { __mkOffers?: unknown }).__mkOffers = undefined;
  }
  if ((await db.cmd<string | null>(["SET", "market:demo:v2", "1", "NX"])) !== "OK") return;
  const { getSeller } = await import("@/lib/market");
  for (const d of DEMO_SELLERS) {
    const s = await getSeller(d.id);
    if (s && d.terms && !s.terms) await saveSeller({ ...s, terms: d.terms });
  }
}
