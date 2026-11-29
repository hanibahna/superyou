import { NextResponse } from "next/server";
import { CLINIC, PROCEDURES, publicProcedure } from "@/lib/clinic";
import { getServices } from "@/lib/site-store";

// Native app: the partner clinic's treatments (mock-up names and prices for now).
// Pending (Admin › Services): an empty list while clinic treatments are off.
export async function GET() {
  const on = (await getServices()).clinicOn === true;
  return NextResponse.json({ partner: CLINIC.partner, mock: CLINIC.mock, note: CLINIC.note, items: on ? PROCEDURES.map(publicProcedure) : [] }, { headers: { "Cache-Control": "public, s-maxage=300" } });
}
