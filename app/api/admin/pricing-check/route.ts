import { NextResponse } from "next/server";
import { z } from "zod";
import { emailPricingCheck } from "@/lib/pricing-email";
import { REPORT_TO } from "@/lib/neo-sync";
import { sendEmail } from "@/lib/email";

export const maxDuration = 120;

// Admin only (the proxy checks /api/admin/* for a signed-in staff member with the "settings" area).
// No body: the pricing check. {guide:{subject,text}}: a pricing guide, sent only to the report addresses.
// attachment (optional): one file, base64, sent instead of the text copy (for example a PDF report).
const Guide = z.object({ guide: z.object({ subject: z.string().min(1).max(200), text: z.string().min(1).max(60000), attachment: z.object({ filename: z.string().min(1).max(120).regex(/^[\w .()-]+$/), content: z.string().min(1).max(4_200_000).regex(/^[A-Za-z0-9+/=]+$/) }).optional() }) });
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  // {ticket:true}: a one-time pass (15 minutes) to send one report email with a file from outside the admin,
  // used when the file can't be loaded in the admin browser. It only ever goes to the report addresses.
  if (body && typeof body === "object" && (body as { ticket?: unknown }).ticket === true) {
    const { randomBytes } = await import("node:crypto");
    const { db } = await import("@/lib/db");
    const ticket = randomBytes(24).toString("hex");
    await db.cmd(["SET", `mailticket:${ticket}`, "1", "EX", "900"]);
    return NextResponse.json({ ticket });
  }
  const g = Guide.safeParse(body);
  if (g.success) {
    const sent: boolean[] = [];
    for (const to of REPORT_TO) sent.push(await sendEmail(to, g.data.guide.subject, g.data.guide.text, [g.data.guide.attachment ?? { filename: "superyou-pricing-guide.txt", content: Buffer.from("\ufeff" + g.data.guide.text, "utf8").toString("base64") }]).catch(() => false));
    return NextResponse.json({ sent, to: REPORT_TO });
  }
  return NextResponse.json(await emailPricingCheck());
}
