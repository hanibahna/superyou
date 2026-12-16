import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { planWorkbook } from "@/lib/plan-workbook";
import { planLabel, planLink, planSchema, planText, savePlan, workbookLink } from "@/lib/plans";
import { limited } from "@/lib/ratelimit";

export const maxDuration = 30;

// Save a routine and, when asked, send it by email (with the tracking workbook attached) and/or WhatsApp.
const body = z.object({
  plan: planSchema,
  name: z.string().trim().max(60).default(""),
  phone: z.string().trim().max(30).default(""),
  email: z.string().trim().max(120).default(""),
  consent: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  const tooMany = await limited(req, "plans", 20);
  if (tooMany) return tooMany;
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Something is missing in this routine. Please try again." }, { status: 400 });
  const d = b.data;
  const phone = d.phone.replace(/[^\d+]/g, "");
  const email = /^\S+@\S+\.\S+$/.test(d.email) ? d.email : "";
  if ((phone || email) && !d.consent) return NextResponse.json({ error: "Please tick that you agree to get your routine from SuperYou." }, { status: 400 });
  if (d.email && !email) return NextResponse.json({ error: "Please check your email address." }, { status: 400 });

  const saved = await savePlan(d.plan);
  const link = planLink(saved.id), workbook = workbookLink(saved.id);
  const first = d.name.split(" ")[0] || "there";
  let sentEmail = false, sentWa = false;

  if (email) {
    const xlsx = await planWorkbook(saved);
    sentEmail = await sendEmail(
      email,
      `Your SuperYou ${planLabel(saved).toLowerCase()}`,
      `Hi ${first},\n\nHere is your ${planLabel(saved).toLowerCase()}.\n\n${planText(saved)}\n\nSee it with the how-to animations: ${link}\n\nYour tracking workbook is attached (Excel; opens in Numbers and Google Sheets too). You can also download it here: ${workbook}\n\n${saved.kind === "workout" ? "General guidance for healthy adults, not medical advice. Check with your doctor before starting a new training programme or supplement." : "Beauty guidance, not a medical diagnosis. Patch-test new products and introduce one active at a time."}\n\nSuperYou · superyoulb.com`,
      [{ filename: `SuperYou ${planLabel(saved)} tracker.xlsx`, content: xlsx.toString("base64") }],
    ).catch(() => false);
  }
  if (phone) {
    const wa = await import("@/lib/whatsapp");
    await wa.upsertContact({ phone, name: d.name || undefined, email: email || undefined, source: `plan-${saved.kind}`, updates: true, tags: [`plan-${saved.kind}`] }).catch(() => null);
    sentWa = await wa.trigger("routinePlan", phone, { first_name: first, title: saved.title, link, workbook }).catch(() => false);
  }
  // Ready-made WhatsApp text, for the page to open WhatsApp with it when we couldn't send it ourselves.
  const waText = `My SuperYou ${planLabel(saved).toLowerCase()}: ${saved.title}\n${link}\n\nTracking workbook: ${workbook}`;
  return NextResponse.json({ id: saved.id, link: `/plans/${saved.id}/`, workbook: `/api/plans/${saved.id}/workbook/`, email: sentEmail, whatsapp: sentWa, waText }, { headers: { "Cache-Control": "no-store" } });
}
