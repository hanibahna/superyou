import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { MARKET } from "@/lib/market-mode";
import { currentSeller } from "@/lib/market-session";
import { getSub, offersOf, saveSub, setOffer } from "@/lib/market";
import { getIndex } from "@/lib/catalog";

// Seller portal actions (signed-in seller only): find products, set prices and stock, mark orders ready.
async function who() {
  if (!MARKET) return { err: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  const s = await currentSeller();
  if (!s) return { err: NextResponse.json({ error: "Please sign in with the link SuperYou sent you" }, { status: 401 }) };
  return { s };
}
const norm = (x: string) => x.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

export async function GET(req: NextRequest) {
  const { s, err } = await who();
  if (err) return err;
  const q = norm(req.nextUrl.searchParams.get("q") ?? "");
  if (q.length < 2) return NextResponse.json({ items: [] });
  const idx = await getIndex();
  const words = q.split(" ");
  const digits = q.replace(/\D/g, "");
  const hits = idx.all.filter((p) => p.status === "active" && ((digits.length >= 6 && (p.barcode ?? "").replace(/\D/g, "") === digits) || p.sku.toLowerCase() === q || words.every((w) => norm(`${p.brand} ${p.name} ${p.variant ?? p.size}`).includes(w)))).slice(0, 25);
  const items = await Promise.all(hits.map(async (p) => {
    const mine = (await offersOf(p.id)).find((o) => o.sellerId === s!.id);
    return { id: p.id, name: p.name, brand: p.brand, size: p.variant ?? p.size, barcode: p.barcode ?? "", image: p.image ?? "", ourPrice: p.price, mine: mine ? { price: mine.price, stock: mine.stock, expiry: mine.expiry } : null };
  }));
  return NextResponse.json({ items });
}

const act = z.discriminatedUnion("action", [
  z.object({ action: z.literal("offer"), productId: z.string().max(80), price: z.number().positive().max(5000), stock: z.number().int().min(0).max(9999), expiry: z.string().regex(/^\d{4}-\d{2}$/).optional().or(z.literal("")) }),
  z.object({ action: z.literal("remove"), productId: z.string().max(80) }),
  z.object({ action: z.literal("csv"), text: z.string().max(200_000) }),
  z.object({ action: z.literal("ready"), subId: z.string().max(60) }),
]);

export async function POST(req: NextRequest) {
  const { s, err } = await who();
  if (err) return err;
  const b = act.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please check the values" }, { status: 400 });
  const a = b.data;
  const idx = await getIndex();
  if (a.action === "offer") {
    const p = idx.byId.get(a.productId);
    if (!p || p.status !== "active") return NextResponse.json({ error: "Product not found" }, { status: 404 });
    await setOffer(p.id, { sellerId: s!.id, price: +a.price.toFixed(2), stock: a.stock, ...(a.expiry ? { expiry: a.expiry } : {}), updatedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "remove") {
    await setOffer(a.productId, { sellerId: s!.id, remove: true });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "csv") {
    // One line per product: barcode (or SKU), price, stock[, expiry YYYY-MM]
    const byCode = new Map<string, string>();
    for (const p of idx.all) { if (p.barcode) byCode.set(p.barcode.replace(/\D/g, ""), p.id); byCode.set(p.sku.toLowerCase(), p.id); byCode.set(p.id, p.id); }
    let done = 0;
    const missed: string[] = [];
    for (const line of a.text.split(/\r?\n/)) {
      const cells = line.split(/[,;\t]/).map((c) => c.trim());
      if (cells.length < 3 || !cells[0] || /barcode|sku/i.test(cells[0])) continue;
      const pid = byCode.get(cells[0]) ?? (cells[0].replace(/\D/g, "").length >= 6 ? byCode.get(cells[0].replace(/\D/g, "")) : undefined) ?? byCode.get(cells[0].toLowerCase());
      const price = Number(cells[1].replace(/[^0-9.]/g, "")), stock = Math.floor(Number(cells[2]));
      if (!pid || !(price > 0 && price <= 5000) || !(stock >= 0)) { missed.push(cells[0]); continue; }
      await setOffer(pid, { sellerId: s!.id, price: +price.toFixed(2), stock, ...(/^\d{4}-\d{2}$/.test(cells[3] ?? "") ? { expiry: cells[3] } : {}), updatedAt: new Date().toISOString() });
      done++;
    }
    return NextResponse.json({ ok: true, done, missed: missed.slice(0, 50), missedCount: missed.length });
  }
  const sub = await getSub(a.subId);
  if (!sub || sub.sellerId !== s!.id) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (sub.status !== "new") return NextResponse.json({ error: "This order is already marked" }, { status: 409 });
  sub.status = "ready"; sub.readyAt = new Date().toISOString();
  await saveSub(sub);
  return NextResponse.json({ ok: true });
}
