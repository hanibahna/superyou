import { limited } from "@/lib/ratelimit";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { MARKET } from "@/lib/market-mode";
import { currentSeller } from "@/lib/market-session";
import { DEAL_MAX_DAYS, DEAL_MIN_DAYS, getSub, liveDeal, newId, offersOf, saveApplication, saveSeller, saveSub, setOffer } from "@/lib/market";
import { db } from "@/lib/db";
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
  z.object({ action: z.literal("offer"), productId: z.string().max(80), price: z.number().positive().max(5000), stock: z.number().int().min(0).max(9999), expiry: z.string().regex(/^\d{4}-\d{2}$/).optional().or(z.literal("")), returnDays: z.number().int().min(10).max(60).optional(), warrantyMonths: z.number().int().min(0).max(36).optional() }),
  z.object({ action: z.literal("remove"), productId: z.string().max(80) }),
  // Seller deal: a lower price until a date; the "was" price is the seller's own price before the deal.
  z.object({ action: z.literal("deal"), productId: z.string().max(80), price: z.number().positive().max(5000).optional(), until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), end: z.boolean().optional() }),
  z.object({ action: z.literal("csv"), text: z.string().max(200_000) }),
  z.object({ action: z.literal("xlsx"), data: z.string().max(4_000_000) }),
  z.object({ action: z.literal("answer"), productId: z.string().max(80), qid: z.string().max(20), a: z.string().trim().min(2).max(800) }),
  z.object({ action: z.literal("message"), text: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("password"), current: z.string().min(1).max(200), next: z.string().min(8).max(200) }),
  z.object({ action: z.literal("request"), brand: z.string().trim().min(1).max(80), name: z.string().trim().min(2).max(200), size: z.string().trim().max(60), barcode: z.string().trim().regex(/^\d{6,14}$/, "barcode"), category: z.string().max(60), price: z.number().positive().max(5000), stock: z.number().int().min(0).max(9999), image: z.string().trim().max(500).regex(/^(https:\/\/\S+)?$/).optional(), link: z.string().trim().max(500).regex(/^(https:\/\/\S+)?$/).optional(), description: z.string().max(3000).optional(), note: z.string().max(500).optional() }),
  z.object({ action: z.literal("ready"), subId: z.string().max(60) }),
  // Set-up and settings (Seller Central)
  z.object({ action: z.literal("profile"), terms: z.object({ returnDays: z.number().int().min(10).max(60), warrantyMonths: z.number().int().min(0).max(36) }).optional(), name: z.string().trim().min(2).max(120).optional(), about: z.string().max(600).optional(), city: z.string().max(80).optional(), area: z.string().max(80).optional(), pickup: z.string().max(300).optional(), phone: z.string().max(30).optional(), prepHours: z.number().int().min(1).max(96).optional(), kind: z.enum(["pharmacy", "beauty", "brand", "sports"]).optional(),
    profile: z.object({ legalName: z.string().max(160).optional(), licence: z.string().max(80).optional(), vat: z.string().max(40).optional(), contact: z.string().max(80).optional(), address: z.string().max(300).optional(), categories: z.array(z.string().max(40)).max(15).optional(), catalogueSize: z.string().max(40).optional(),
      payout: z.object({ method: z.enum(["bank", "whish"]), bank: z.string().max(80).optional(), holder: z.string().max(120).optional(), account: z.string().max(40).optional(), whish: z.string().max(30).optional() }).optional() }).optional() }),
  z.object({ action: z.literal("doc"), name: z.string().max(120), type: z.string().max(80), data: z.string().max(2_200_000) }),
  z.object({ action: z.literal("submit") }),
  z.object({ action: z.literal("match"), productId: z.string().max(80), price: z.number().positive().max(5000) }),
]);

export async function POST(req: NextRequest) {
  const { s, err } = await who();
  if (err) return err;
  const b = act.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: b.error.issues.some((i) => i.message === "barcode") ? "Please enter the barcode (6–14 digits)" : "Please check the values" }, { status: 400 });
  const a = b.data;
  const idx = await getIndex();
  if (a.action === "offer") {
    const p = idx.byId.get(a.productId);
    if (!p || p.status !== "active") return NextResponse.json({ error: "Product not found" }, { status: 404 });
    // Layer 3: the seller's own extras on this offer (never below SuperYou's 10 days); unset = the seller's defaults.
    const prev = (await offersOf(p.id)).find((o) => o.sellerId === s!.id);
    const rd = a.returnDays ?? prev?.returnDays, wm = a.warrantyMonths ?? prev?.warrantyMonths;
    // Saving a price that differs from a live deal's ends the deal (setOffer keeps it when the price is unchanged).
    await setOffer(p.id, { sellerId: s!.id, price: +a.price.toFixed(2), stock: a.stock, ...(a.expiry ? { expiry: a.expiry } : {}), ...(rd !== undefined ? { returnDays: Math.max(10, rd) } : {}), ...(wm !== undefined ? { warrantyMonths: wm } : {}), updatedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "answer") {
    // Only a seller of this product (with an offer on it) can answer, and without contact details.
    if (!(await offersOf(a.productId)).some((o) => o.sellerId === s!.id)) return NextResponse.json({ error: "You can answer questions about products you sell" }, { status: 403 });
    if (/https?:\/\/|www\.|\+?\d[\d\s-]{7,}|@\w+\./i.test(a.a)) return NextResponse.json({ error: "Please leave out phone numbers, emails and links." }, { status: 400 });
    if (!(await (await import("@/lib/market-extra")).answerQuestion(a.productId, a.qid, s!.id, a.a))) return NextResponse.json({ error: "Question not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "message") {
    await (await import("@/lib/market-extra")).postMessage(s!.id, "seller", a.text);
    return NextResponse.json({ ok: true });
  }
  if (a.action === "password") {
    const stop = await limited(req, "mk-pw", 10);
    if (stop) return stop;
    if (!(await (await import("@/lib/market-extra")).changePassword(s!.email, a.current, a.next))) return NextResponse.json({ error: "The current password is not right" }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "request") {
    if (idx.all.some((p) => p.barcode && p.barcode.replace(/\D/g, "") === a.barcode)) return NextResponse.json({ error: "This barcode is already in the catalogue: search it under Add a product." }, { status: 409 });
    const { image, link, description, note, ...rest } = a;
    void rest.category;
    await (await import("@/lib/market-extra")).addRequest({ sellerId: s!.id, brand: a.brand, name: a.name, size: a.size, barcode: a.barcode, category: a.category, price: +a.price.toFixed(2), stock: a.stock, ...(image ? { image } : {}), ...(link ? { link } : {}), ...(description ? { description } : {}), ...(note ? { note } : {}) });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "deal") {
    const prev = (await offersOf(a.productId)).find((o) => o.sellerId === s!.id);
    if (!prev) return NextResponse.json({ error: "List the product first" }, { status: 400 });
    if (a.end) {
      if (!liveDeal(prev)) return NextResponse.json({ ok: true });
      await setOffer(a.productId, { ...prev, price: prev.wasPrice!, wasPrice: undefined, dealUntil: undefined, priceSince: undefined, updatedAt: new Date().toISOString() });
      return NextResponse.json({ ok: true });
    }
    const was = liveDeal(prev) ? prev.wasPrice! : prev.price;
    const since = new Date(liveDeal(prev) ? "1970-01-01" : prev.priceSince ?? prev.updatedAt).getTime();
    // The earlier price has to be one the seller really charged, for at least a week, so the saving shown is true.
    if (Date.now() - since < DEAL_MIN_DAYS * 86_400_000) return NextResponse.json({ error: `Your current price must have been on sale for ${DEAL_MIN_DAYS} days before you can show a saving against it.` }, { status: 400 });
    const today = new Date().toISOString().slice(0, 10), max = new Date(Date.now() + DEAL_MAX_DAYS * 86_400_000).toISOString().slice(0, 10);
    if (!a.price || !a.until || a.price >= was || a.until < today || a.until > max) return NextResponse.json({ error: `Set a deal price below ${was.toFixed(2)} and an end date within ${DEAL_MAX_DAYS} days.` }, { status: 400 });
    await setOffer(a.productId, { ...prev, price: +a.price.toFixed(2), wasPrice: was, dealUntil: a.until, priceSince: prev.priceSince, updatedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "remove") {
    await setOffer(a.productId, { sellerId: s!.id, remove: true });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "csv" || a.action === "xlsx") {
    // One line per product: barcode (or SKU), price, stock[, expiry YYYY-MM]. An Excel file is read as its first sheet.
    let text = a.action === "csv" ? a.text : "";
    if (a.action === "xlsx") {
      try {
        const ExcelJS = (await import("exceljs")).default;
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(Buffer.from(a.data, "base64") as unknown as ArrayBuffer);
        const ws = wb.worksheets[0];
        const rows: string[] = [];
        const cell = (v: unknown): string => v instanceof Date ? v.toISOString().slice(0, 7) : v && typeof v === "object" ? String((v as { result?: unknown; text?: unknown }).result ?? (v as { text?: unknown }).text ?? "") : String(v ?? "");
        ws?.eachRow((r) => { rows.push([1, 2, 3, 4].map((i) => cell(r.getCell(i).value).replace(/[,;\t]/g, " ").trim()).join("\t")); });
        text = rows.slice(0, 5000).join("\n");
      } catch { return NextResponse.json({ error: "Could not read that Excel file. Save it as .xlsx or CSV and try again." }, { status: 400 }); }
    }
    const byCode = new Map<string, string>();
    for (const p of idx.all) { if (p.barcode) byCode.set(p.barcode.replace(/\D/g, ""), p.id); byCode.set(p.sku.toLowerCase(), p.id); byCode.set(p.id, p.id); }
    let done = 0;
    const missed: string[] = [];
    for (const line of text.split(/\r?\n/)) {
      const cells = line.split(/[,;\t]/).map((c) => c.trim());
      if (cells.length < 3 || !cells[0] || /barcode|sku/i.test(cells[0])) continue;
      const pid = byCode.get(cells[0]) ?? (cells[0].replace(/\D/g, "").length >= 6 ? byCode.get(cells[0].replace(/\D/g, "")) : undefined) ?? byCode.get(cells[0].toLowerCase());
      const price = Number(cells[1].replace(/[^0-9.]/g, "")), stock = Math.floor(Number(cells[2]));
      if (!pid || !(price > 0 && price <= 5000) || !(stock >= 0)) { missed.push(cells[0]); continue; }
      const prevOffer = (await offersOf(pid)).find((o) => o.sellerId === s!.id);
      await setOffer(pid, { ...(prevOffer?.returnDays ? { returnDays: prevOffer.returnDays } : {}), ...(prevOffer?.warrantyMonths ? { warrantyMonths: prevOffer.warrantyMonths } : {}), sellerId: s!.id, price: +price.toFixed(2), stock, ...(/^\d{4}-\d{2}$/.test(cells[3] ?? "") ? { expiry: cells[3] } : {}), updatedAt: new Date().toISOString() });
      done++;
    }
    return NextResponse.json({ ok: true, done, missed: missed.slice(0, 50), missedCount: missed.length });
  }
  if (a.action === "match") {
    // Pricing: change only the price of an existing offer.
    const o = (await offersOf(a.productId)).find((x) => x.sellerId === s!.id);
    if (!o) return NextResponse.json({ error: "Offer not found" }, { status: 404 });
    await setOffer(a.productId, { ...o, price: +a.price.toFixed(2), updatedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "profile") {
    const { action: _a, profile, ...top } = a;
    void _a;
    await saveSeller({ ...s!, ...Object.fromEntries(Object.entries(top).filter(([, v]) => v !== undefined)), profile: { ...(s!.profile ?? {}), ...(profile ?? {}) } });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "doc") {
    if (!/^data:(application\/pdf|image\/(jpeg|png|webp|heic));base64,/.test(a.data)) return NextResponse.json({ error: "Documents must be PDF or photos" }, { status: 400 });
    const docs = s!.profile?.docs ?? [];
    if (docs.length >= 5) return NextResponse.json({ error: "Up to 5 documents" }, { status: 400 });
    await db.cmd(["SET", `mkt:doc:${s!.id}:${docs.length}`, a.data]);
    await saveSeller({ ...s!, profile: { ...(s!.profile ?? {}), docs: [...docs, { name: a.name, type: a.type, size: Math.round((a.data.length * 3) / 4) }] } });
    return NextResponse.json({ ok: true });
  }
  if (a.action === "submit") {
    const p = s!.profile ?? {};
    const missing = [!p.legalName && "registered company name", !(s!.pickup || p.address) && "pick-up address", !p.payout && "payout details", !(p.docs?.length) && "a licence or register document"].filter(Boolean);
    if (missing.length) return NextResponse.json({ error: `Please add: ${missing.join(", ")}.` }, { status: 400 });
    if (s!.status !== "draft") return NextResponse.json({ ok: true });
    const at = new Date().toISOString();
    await saveSeller({ ...s!, status: "pending", profile: { ...p, submittedAt: at } });
    // The review appears in Admin → Marketplace → Applications.
    await saveApplication({ id: newId("APP-"), at, status: "new", business: s!.name, legalName: p.legalName ?? "", kind: s!.kind, licence: p.licence ?? "", vat: p.vat ?? "", contact: p.contact ?? "", phone: s!.phone, email: s!.email, city: s!.city, address: s!.pickup || p.address || "", categories: p.categories ?? [], catalogueSize: p.catalogueSize ?? "", message: "Signed up in Seller Central.", docs: p.docs ?? [], sellerId: s!.id, docKey: s!.id });
    return NextResponse.json({ ok: true });
  }
  const sub = await getSub(a.subId);
  if (!sub || sub.sellerId !== s!.id) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (sub.status !== "new") return NextResponse.json({ error: "This order is already marked" }, { status: 409 });
  sub.status = "ready"; sub.readyAt = new Date().toISOString();
  await saveSub(sub);
  return NextResponse.json({ ok: true });
}
