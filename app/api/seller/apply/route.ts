import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { limited } from "@/lib/ratelimit";
import { MARKET } from "@/lib/market-mode";
import { newId, saveApplication } from "@/lib/market";

// "Sell on SuperYou": a pharmacy, beauty store or brand applies. Documents (licence, registration) are
// kept with the application for the team's review only.
const doc = z.object({ name: z.string().max(120), type: z.string().max(80), data: z.string().max(2_200_000) });
const schema = z.object({
  business: z.string().min(2).max(120), legalName: z.string().max(160).default(""), kind: z.enum(["pharmacy", "beauty", "brand", "sports"]),
  licence: z.string().max(80).default(""), vat: z.string().max(40).default(""), contact: z.string().min(2).max(80),
  phone: z.string().min(6).max(30), email: z.string().email().max(160), city: z.string().min(2).max(80), address: z.string().min(3).max(300),
  categories: z.array(z.string().max(40)).max(15).default([]), catalogueSize: z.string().max(40).default(""), message: z.string().max(1500).default(""),
  docs: z.array(doc).max(3).default([]),
});

export async function POST(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const tooMany = await limited(req, "sellerapply", 5);
  if (tooMany) return tooMany;
  const b = schema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please check the form: " + b.error.issues.map((i) => i.path.join(".")).join(", ") }, { status: 400 });
  const { docs, ...rest } = b.data;
  if (docs.some((d) => !/^data:(application\/pdf|image\/(jpeg|png|webp|heic));base64,/.test(d.data))) return NextResponse.json({ error: "Documents must be PDF or photos" }, { status: 400 });
  const id = newId("APP-");
  for (let i = 0; i < docs.length; i++) await db.cmd(["SET", `mkt:doc:${id}:${i}`, docs[i].data]);
  await saveApplication({ ...rest, id, at: new Date().toISOString(), status: "new", docs: docs.map((d) => ({ name: d.name, type: d.type, size: Math.round((d.data.length * 3) / 4) })) });
  return NextResponse.json({ ok: true, id });
}
