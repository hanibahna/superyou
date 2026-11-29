import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { REPORT_TO } from "@/lib/neo-sync";
import { sendEmail } from "@/lib/email";

export const maxDuration = 120;

// One report email with one attached file, to the report addresses only. Needs a one-time ticket made in
// the admin (POST /api/admin/pricing-check/ {ticket:true}); the ticket is spent on first use.
const Body = z.object({
  ticket: z.string().regex(/^[a-f0-9]{48}$/),
  subject: z.string().min(1).max(200),
  text: z.string().min(1).max(60000),
  attachment: z.object({ filename: z.string().min(1).max(120).regex(/^[\w .()-]+$/), content: z.string().min(1).max(4_200_000).regex(/^[A-Za-z0-9+/=]+$/) }),
});
export async function POST(req: Request) {
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const spent = await db.cmd<number>(["DEL", `mailticket:${b.data.ticket}`]);
  if (!spent) return NextResponse.json({ error: "Ticket not valid" }, { status: 403 });
  const sent: boolean[] = [];
  for (const to of REPORT_TO) sent.push(await sendEmail(to, b.data.subject, b.data.text, [b.data.attachment]).catch(() => false));
  return NextResponse.json({ sent, to: REPORT_TO });
}
