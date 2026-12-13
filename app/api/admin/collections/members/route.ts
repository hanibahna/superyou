import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { getIndex, getProductsDetailed, saveProducts } from "@/lib/catalog";
import { getCollections, saveCollections } from "@/lib/site-store";

export const maxDuration = 120;

const row = (p: { id: string; sku: string; name: string; brand: string; price: number; inStock: boolean; status?: string; image?: string; category: string }) =>
  ({ id: p.id, sku: p.sku, name: p.name, brand: p.brand, price: p.price, inStock: p.inStock, status: p.status ?? "active", image: p.image ?? "", category: p.category });

// Admin → Collections → a collection's products. GET ?key=… lists the products tagged into it;
// add &q=… to search the catalog for products to add.
export async function GET(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const key = (req.nextUrl.searchParams.get("key") ?? "").trim().toLowerCase();
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
  if (!key) return NextResponse.json({ error: "No collection" }, { status: 400 });
  const all = (await getIndex()).all;
  const inIt = (p: (typeof all)[number]) => p.collections?.some((c) => c.toLowerCase() === key);
  const members = all.filter(inIt).sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
  const words = q.split(/\s+/).filter(Boolean);
  const found = words.length
    ? all.filter((p) => !inIt(p) && p.status !== "draft" && words.every((w) => `${p.brand} ${p.name} ${p.sku}`.toLowerCase().includes(w))).slice(0, 40)
    : [];
  return NextResponse.json({ total: members.length, inStock: members.filter((p) => p.inStock).length, members: members.slice(0, 1500).map(row), found: found.map(row) });
}

const body = z.object({
  key: z.string().min(1).max(200).regex(/^[A-Za-z0-9/_&-]+$/),
  add: z.array(z.string().max(80)).max(3000).optional(),
  remove: z.array(z.string().max(80)).max(3000).optional(),
  // Creates the collection if it does not exist yet.
  create: z.object({ title: z.string().min(1).max(120), description: z.string().max(2000) }).optional(),
});

// POST { key, add?: ids, remove?: ids, create? }: tags or untags products (their "collections" field).
export async function POST(req: NextRequest) {
  const denied = await adminGuard();
  if (denied) return denied;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Send { key, add?, remove? }" }, { status: 400 });
  const key = p.data.key.toLowerCase();
  if (p.data.create) {
    const cols = await getCollections();
    if (!cols.items.some((c) => c.key.toLowerCase() === key)) await saveCollections({ items: [{ key, title: p.data.create.title, description: p.data.create.description, image: "", rule: "", brands: [], hidden: false }, ...cols.items] });
  }
  const add = new Set(p.data.add ?? []);
  const remove = new Set(p.data.remove ?? []);
  const ids = [...new Set([...add, ...remove])];
  const changed = (await getProductsDetailed(ids)).flatMap((prod) => {
    const cur = prod.collections ?? [];
    const has = cur.some((c) => c.toLowerCase() === key);
    if (add.has(prod.id) && !has) return [{ ...prod, collections: [...cur, key] }];
    if (remove.has(prod.id) && has) return [{ ...prod, collections: cur.filter((c) => c.toLowerCase() !== key) }];
    return [];
  });
  await saveProducts(changed);
  return NextResponse.json({ ok: true, changed: changed.length });
}
