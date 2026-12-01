import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard } from "@/lib/admin-auth";
import { loadCtx, makeOrders, runBatch, simulate, type BatchParams, type Customer } from "@/lib/purchase-sim";

export const maxDuration = 120;

const customer = z.object({
  prime: z.enum(["none", "member", "join", "year"]), waFirst: z.boolean(), welcome: z.boolean(), club: z.boolean(), appFirst: z.boolean(),
  subscribe: z.enum(["none", "first", "unlocked"]), code: z.string().max(40), zone: z.string().max(60).optional(),
});
const pct = z.number().min(0).max(100);
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("init") }),
  z.object({ action: z.literal("search"), q: z.string().max(80) }),
  z.object({ action: z.literal("single"), scenarios: z.array(z.string()).min(1).max(8), items: z.array(z.object({ productId: z.string(), qty: z.number().int().min(1).max(50) })).min(1).max(30), customer, courierCost: z.number().min(0).max(100), assumeMarginPct: z.number().min(0).max(90) }),
  z.object({
    action: z.literal("batch"), scenarios: z.array(z.string()).min(1).max(8),
    params: z.object({
      orders: z.number().int().min(1).max(2000), seed: z.number().int(), itemsMin: z.number().int().min(1).max(10), itemsMax: z.number().int().min(1).max(10), qtyMax: z.number().int().min(1).max(10),
      priceMin: z.number().min(0), priceMax: z.number().min(0), brand: z.string().max(80), category: z.string().max(80),
      shares: z.object({ primeMember: pct, primeJoin: pct, waFirst: pct, welcome: pct, club: pct, appFirst: pct, subFirst: pct, subUnlocked: pct, code: pct }),
      code: z.string().max(40), courierCost: z.number().min(0).max(100), refusedPct: pct, assumeMarginPct: z.number().min(0).max(90),
    }),
  }),
]);

export async function POST(req: NextRequest) {
  const denied = await adminGuard("settings");
  if (denied) return denied;
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: p.error.issues[0]?.message ?? "Check the form" }, { status: 400 });
  const b = p.data;
  const ctx = await loadCtx();
  if (b.action === "init") {
    const brands = [...new Set(ctx.all.map((x) => x.brand))].sort();
    const categories = [...new Set(ctx.all.map((x) => x.category).filter(Boolean))].sort();
    const costKnown = Math.round((ctx.all.filter((x) => typeof x.cost === "number" && x.cost > 0).length / Math.max(1, ctx.all.length)) * 100);
    return NextResponse.json({
      scenarios: ctx.packs.map((s) => ({ id: s.id, name: s.name, active: s.active, wa: !!s.pack.growth.waPrice?.enabled, waMargin: s.pack.growth.waPrice?.marginPct ?? null, delivery: s.pack.delivery, prime: { enabled: s.pack.growth.prime.enabled, monthly: s.pack.growth.prime.monthlyPrice, yearly: s.pack.growth.prime.yearlyPrice, freeMin: s.pack.growth.prime.freeMin }, floorPct: s.pack.margins.floorPct })),
      brands, categories, products: ctx.all.length, costKnown, courierCost: ctx.settings.delivery.fee, zones: ctx.settings.delivery.zones.map((z) => z.name),
    });
  }
  if (b.action === "search") {
    const q = b.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = ctx.all.filter((x) => q.every((w) => `${x.brand} ${x.name} ${x.sku}`.toLowerCase().includes(w))).slice(0, 15);
    return NextResponse.json({ hits: hits.map((x) => ({ id: x.id, name: x.name, brand: x.brand, price: x.price, cost: x.cost ?? null, inStock: x.inStock !== false })) });
  }
  const chosen = ctx.packs.filter((s) => b.scenarios.includes(s.id));
  if (!chosen.length) return NextResponse.json({ error: "Choose at least one scenario" }, { status: 400 });
  if (b.action === "single") {
    return NextResponse.json({ results: chosen.map((s) => simulate(ctx, s.pack, b.items, b.customer as Customer, b.courierCost, b.assumeMarginPct, s.name)) });
  }
  const orders = makeOrders(ctx, b.params as BatchParams);
  if (!orders.length) return NextResponse.json({ error: "No products match these filters" }, { status: 400 });
  return NextResponse.json({ results: chosen.map((s) => runBatch(ctx, s.pack, orders, b.params as BatchParams, s.name)), orders: orders.length });
}
