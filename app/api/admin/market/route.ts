import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminGuard, currentAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/db";
import { MARKET } from "@/lib/market-mode";
import { getApplication, getCfg, getSeller, getSub, recordPayout, saveApplication, saveCfg, saveSeller, saveSub, sellers, sellerToken, setOffer, slugifySeller, type Seller } from "@/lib/market";

const origin = (req: NextRequest) => process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;

// Admin → Marketplace: applications, sellers, pick-up round, payouts, commission grid.
const act = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), id: z.string().max(60) }),
  z.object({ action: z.literal("decline"), id: z.string().max(60) }),
  z.object({ action: z.literal("status"), sellerId: z.string().max(60), status: z.enum(["active", "paused", "draft", "pending"]) }),
  z.object({ action: z.literal("link"), sellerId: z.string().max(60) }),
  z.object({ action: z.literal("picked"), subId: z.string().max(60) }),
  z.object({ action: z.literal("payout"), sellerId: z.string().max(60), subIds: z.array(z.string().max(60)).max(500), adjIds: z.array(z.string().max(60)).max(500).default([]), ref: z.string().max(80) }),
  z.object({ action: z.literal("cfg"), rates: z.record(z.string(), z.number().min(0).max(50)), defaultRate: z.number().min(0).max(50), orderFee: z.number().min(0).max(20), holdDays: z.number().int().min(0).max(60), returnFee: z.number().min(0).max(20).optional(), pilotRate: z.number().min(0).max(50), pilotUntil: z.string().max(10) }),
  z.object({ action: z.literal("demo"), add: z.boolean() }),
  z.object({ action: z.literal("request"), id: z.string().max(20), approve: z.boolean(), category: z.string().max(60).optional(), reply: z.string().max(300).optional() }),
  z.object({ action: z.literal("answer"), productId: z.string().max(80), qid: z.string().max(20), a: z.string().trim().min(2).max(800) }),
  z.object({ action: z.literal("hideq"), productId: z.string().max(80), qid: z.string().max(20) }),
  z.object({ action: z.literal("message"), sellerId: z.string().max(60), text: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("readmsg"), sellerId: z.string().max(60) }),
  z.object({ action: z.literal("banner"), banner: z.object({ title: z.string().trim().max(120), text: z.string().max(200).optional(), href: z.string().max(200).regex(/^(\/[^\s]*)?$/, "Use a link on this site, starting with /").optional().or(z.literal("")), button: z.string().max(30).optional(), until: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional() }).nullable() }),
  z.object({ action: z.literal("rules"), rules: z.record(z.string().max(40), z.object({ returns: z.enum(["unopened", "sealed", "none"]), note: z.string().max(300), warranty: z.boolean().optional() })) }),
]);

export async function GET(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const no = await adminGuard();
  if (no) return no;
  // An applicant's document (admin only).
  const app = req.nextUrl.searchParams.get("doc"), n = Number(req.nextUrl.searchParams.get("n") ?? 0);
  const key = app ? (await getApplication(app))?.docKey ?? app : null;
  const data = key ? await db.cmd<string | null>(["GET", `mkt:doc:${key}:${n}`]) : null;
  const m = data?.match(/^data:([^;]+);base64,(.*)$/);
  if (!m) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(Buffer.from(m[2], "base64"), { headers: { "Content-Type": m[1], "Cache-Control": "private, no-store", "Content-Disposition": "inline" } });
}

export async function POST(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const no = await adminGuard();
  if (no) return no;
  const me = await currentAdmin();
  const b = act.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please check the values" }, { status: 400 });
  const a = b.data;
  if (a.action === "approve" || a.action === "decline") {
    const app = await getApplication(a.id);
    if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });
    const existing = app.sellerId ? await getSeller(app.sellerId) : null;
    if (a.action === "decline") {
      app.status = "declined"; await saveApplication(app);
      if (existing && existing.status === "pending") await saveSeller({ ...existing, status: "draft" }); // back to set-up, to fix and resend
      return NextResponse.json({ ok: true });
    }
    if (existing) {
      // Signed up in Seller Central: the account already exists, it goes live.
      await saveSeller({ ...existing, status: "active", joined: new Date().toISOString().slice(0, 10) });
      app.status = "approved"; await saveApplication(app);
      return NextResponse.json({ ok: true, link: `${origin(req)}/seller/` });
    }
    const taken = new Set([...(await sellers()).values()].map((s) => s.slug));
    let slug = slugifySeller(app.business), i = 2;
    while (taken.has(slug)) slug = `${slugifySeller(app.business)}-${i++}`;
    const s: Seller = { id: app.sellerId ?? `s-${slug}`.slice(0, 40), slug, name: app.business, kind: app.kind, city: app.city, area: app.city, about: "", phone: app.phone, email: app.email, pickup: app.address, rating: 0, ratings: 0, joined: new Date().toISOString().slice(0, 10), status: "active", prepHours: 24 };
    await saveSeller(s);
    app.status = "approved"; app.sellerId = s.id;
    await saveApplication(app);
    return NextResponse.json({ ok: true, link: `${origin(req)}/api/seller/login/?t=${sellerToken(s.id)}` });
  }
  if (a.action === "status") {
    const s = await getSeller(a.sellerId);
    if (!s) return NextResponse.json({ error: "Seller not found" }, { status: 404 });
    await saveSeller({ ...s, status: a.status });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "link") {
    const s = await getSeller(a.sellerId);
    if (!s) return NextResponse.json({ error: "Seller not found" }, { status: 404 });
    return NextResponse.json({ ok: true, link: `${origin(req)}/api/seller/login/?t=${sellerToken(s.id)}` });
  }
  if (a.action === "picked") {
    const sub = await getSub(a.subId);
    if (!sub) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (sub.status === "new" || sub.status === "ready") { sub.status = "picked"; sub.pickedAt = new Date().toISOString(); await saveSub(sub); }
    return NextResponse.json({ ok: true });
  }
  if (a.action === "payout") {
    const p = await recordPayout(a.sellerId, a.subIds, a.ref, me?.name ?? "admin", a.adjIds);
    return NextResponse.json({ ok: true, payout: p });
  }
  if (a.action === "answer" || a.action === "hideq" || a.action === "message" || a.action === "readmsg") {
    const x = await import("@/lib/market-extra");
    if (a.action === "answer") await x.answerQuestion(a.productId, a.qid, (await import("@/lib/market")).SELF, a.a);
    if (a.action === "hideq") await x.hideQuestion(a.productId, a.qid);
    if (a.action === "message") await x.postMessage(a.sellerId, "superyou", a.text);
    if (a.action === "readmsg") await x.markRead(a.sellerId, "superyou");
    return NextResponse.json({ ok: true });
  }
  if (a.action === "request") {
    // Approve: add the product to the catalogue (SuperYou does not stock it) and put the seller's offer on it.
    const x = await import("@/lib/market-extra");
    const r = await x.getRequest(a.id);
    if (!r || r.status !== "new") return NextResponse.json({ error: "Request not found" }, { status: 404 });
    if (!a.approve) { await x.saveRequest({ ...r, status: "declined", ...(a.reply ? { reply: a.reply } : {}) }); return NextResponse.json({ ok: true }); }
    const { upsertProducts } = await import("@/lib/catalog-admin");
    const rep = await upsertProducts([{ sku: `MK-${r.barcode}`, name: r.name, brand: r.brand, category: a.category || r.category, size: r.size, barcode: r.barcode, price: r.price, stock: 0, inStock: false, status: "active", images: r.image ? [r.image] : [], description: r.description ?? "", source: "marketplace-request" }]);
    const p = rep.products[0];
    if (!p) return NextResponse.json({ error: rep.errors[0]?.errors.join(", ") ?? "Could not add the product" }, { status: 400 });
    await setOffer(p.id, { sellerId: r.sellerId, price: r.price, stock: r.stock, updatedAt: new Date().toISOString() });
    await x.saveRequest({ ...r, status: "approved", productId: p.id, ...(a.reply ? { reply: a.reply } : {}) });
    return NextResponse.json({ ok: true, productId: p.id });
  }
  if (a.action === "banner") {
    const cfg = await getCfg();
    await saveCfg({ ...cfg, banner: a.banner ? { title: a.banner.title, ...(a.banner.text ? { text: a.banner.text } : {}), ...(a.banner.href ? { href: a.banner.href } : {}), ...(a.banner.button ? { button: a.banner.button } : {}), ...(a.banner.until ? { until: a.banner.until } : {}) } : undefined });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "cfg") {
    const { action: _, ...rest } = a;
    void _;
    await saveCfg({ ...(await getCfg()), ...rest });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "rules") {
    await saveCfg({ ...(await getCfg()), productRules: a.rules });
    return NextResponse.json({ ok: true });
  }
  const seed = await import("@/lib/market-seed");
  if (a.add) {
    const { getAllProducts } = await import("@/lib/catalog");
    return NextResponse.json({ ok: true, offers: await seed.seedDemoSellers(await getAllProducts()) });
  }
  await seed.removeDemoSellers();
  return NextResponse.json({ ok: true });
}
