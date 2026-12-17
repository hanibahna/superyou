import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/ratelimit";
import { POLICY_VERSION } from "@/lib/market-policies";
import { MARKET } from "@/lib/market-mode";
import { createAccount, saveSeller, SELLER_COOKIE, sellers, sellerToken, slugifySeller, type Seller } from "@/lib/market";

// "Create your seller account": business name, name, email, mobile and a password. The account starts
// in set-up (draft); the seller finishes the steps in Seller Central and sends it for review.
const schema = z.object({
  business: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(6).max(30),
  password: z.string().min(8).max(200),
  kind: z.enum(["pharmacy", "beauty", "brand", "sports"]),
  city: z.string().trim().min(2).max(80),
  accept: z.literal(true),
});

export async function POST(req: NextRequest) {
  if (!MARKET) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const tooMany = await limited(req, "sellersignup", 6);
  if (tooMany) return tooMany;
  const b = schema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: b.error.issues.some((i) => i.path[0] === "accept") ? "Please accept the Seller Agreement." : b.error.issues.some((i) => i.path[0] === "password") ? "The password needs at least 8 characters." : "Please check the form." }, { status: 400 });
  const d = b.data;
  const taken = new Set([...(await sellers()).values()].map((s) => s.slug));
  let slug = slugifySeller(d.business), i = 2;
  while (taken.has(slug)) slug = `${slugifySeller(d.business)}-${i++}`;
  const id = `s-${slug}`.slice(0, 40);
  if (!(await createAccount(d.email, d.password, id))) return NextResponse.json({ error: "There is already a seller account with this email. Sign in instead." }, { status: 409 });
  const s: Seller = { id, slug, name: d.business, kind: d.kind, city: d.city, area: d.city, about: "", phone: d.phone, email: d.email.toLowerCase(), pickup: "", rating: 0, ratings: 0, joined: new Date().toISOString().slice(0, 10), status: "draft", prepHours: 24, profile: { contact: d.name, agreement: { version: POLICY_VERSION, at: new Date().toISOString() } } };
  await saveSeller(s);
  const res = NextResponse.json({ ok: true, next: "/seller/?tab=setup" });
  res.cookies.set(SELLER_COOKIE, sellerToken(id), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return res;
}
