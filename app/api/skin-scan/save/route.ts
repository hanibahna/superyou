import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { limited } from "@/lib/ratelimit";
import { getScan, routineText, savedScanSchema, saveScan, scanLink } from "@/lib/scans";

// Save a skin scan (no photo) and send it to the customer on WhatsApp and/or email.
export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "scansave", 10);
  if (tooMany) return tooMany;
  const p = savedScanSchema.extend({
    name: z.string().trim().max(60).default(""),
    phone: z.string().trim().max(30).default(""),
    email: z.string().trim().max(120).default(""),
    consent: z.literal(true),
    samples: z.boolean().default(false), // ticked "send me a free samples code" (offers on WhatsApp)
  }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Please add your WhatsApp number or email" }, { status: 400 });
  const d = p.data;
  const phone = d.phone.replace(/[^\d+]/g, "");
  if (!phone && !/^\S+@\S+\.\S+$/.test(d.email)) return NextResponse.json({ error: "Please add your WhatsApp number or email" }, { status: 400 });
  const s = await saveScan({ analysis: d.analysis, steps: d.steps, name: d.name, phone, email: d.email });
  const link = scanLink(s);
  let whatsapp = false, email = false;
  // Free samples on a first order: one personal code per WhatsApp number, only if they asked for it.
  const g = await (await import("@/lib/growth-store")).getGrowth();
  let offer: { code: string; until: string } | undefined;
  let offerNote = "";
  if (phone && d.samples && g.skinScan.samples !== false) {
    const gs = await import("@/lib/growth-store");
    const prev = await gs.orderIdsByPhone(phone, 1).catch(() => [] as string[]);
    if (prev.length) offerNote = "first-orders-only";
    else {
      const { voucher, isNew } = await gs.scanSamplesCode((await import("@/lib/wa")).normPhone(phone), (s.analysis.skinType ?? "").toLowerCase(), g.skinScan.samplesDays ?? 30);
      if (voucher) {
        offer = { code: voucher.code, until: new Date(voucher.expires).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Asia/Beirut" }) };
        if (isNew) await (await import("@/lib/scan-stats")).countClaim().catch(() => {});
      } else offerNote = "already-used";
    }
    await (await import("@/lib/whatsapp")).upsertContact({ phone, name: d.name || undefined, email: d.email || undefined, source: "superscan", updates: true, offers: true, tags: ["superscan"] }).catch(() => null);
  }
  const first = d.name.split(" ")[0] || "there";
  const skin = (s.analysis.skinType ?? "").toLowerCase();
  if (phone) {
    const wa = await import("@/lib/whatsapp");
    // Results + code in one message (template skin_scan_samples); until Meta approves it, the results message.
    if (offer) whatsapp = await wa.trigger("skinScanSamples", phone, { first_name: first, skin_type: skin, link, code: offer.code, until: offer.until }).catch(() => false);
    if (!whatsapp) whatsapp = await wa.trigger("skinScanResult", phone, { first_name: first, skin_type: skin, routine: routineText(s).slice(0, 900), link }).catch(() => false);
  }
  const offerText = offer ? `\n\nYour free samples code for your first order: ${offer.code} (valid until ${offer.until}). Type it in the discount box at checkout and we'll add samples that suit your skin.` : "";
  if (d.email) email = await sendEmail(d.email, "Your SuperScan results and routine", `Hi ${first},\n\nYour skin today: ${s.analysis.skinType ?? ""} skin${s.analysis.concerns.length ? `, focus on ${s.analysis.concerns.join(", ")}` : ""}.\n\nYour routine:\n${routineText(s)}\n\nSee it with the products and add them to your bag: ${link}${offerText}\n\nTake a new scan in 6 weeks to see your progress.\n\nThis is a cosmetic AI assessment, not a medical diagnosis.\n\nSuperYou · superyoulb.com`).catch(() => false);
  return NextResponse.json({ ok: true, link: `/skin-scan/r/${s.id}/?t=${s.token}`, whatsapp, email, offer, offerNote });
}

// A saved scan by its private link (for comparing when rescanning).
export async function GET(req: NextRequest) {
  const s = await getScan(req.nextUrl.searchParams.get("id") ?? "");
  const t = req.nextUrl.searchParams.get("t") ?? "";
  if (!s || t.length !== s.token.length || !timingSafeEqual(Buffer.from(t), Buffer.from(s.token))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ createdAt: s.createdAt, analysis: s.analysis });
}
