import { NextResponse, type NextRequest } from "next/server";
import { planWorkbook } from "@/lib/plan-workbook";
import { getPlan, planLabel } from "@/lib/plans";

export const maxDuration = 30;

// The tracking workbook for a saved routine (Excel; opens in Numbers and Google Sheets too).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPlan(id);
  if (!p) return NextResponse.json({ error: "This routine link has expired. Build it again on superyoulb.com." }, { status: 404 });
  const buf = await planWorkbook(p);
  const name = `SuperYou ${planLabel(p)} tracker.xlsx`;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
