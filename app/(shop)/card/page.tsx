import { CardView } from "@/components/XmasDance";
import { xmasPublic } from "@/lib/xmas-store";

export const dynamic = "force-dynamic";

type SP = Promise<{ to?: string; from?: string; m?: string; d?: string; c?: string }>;
const clean = (s?: string) => (s ?? "").replace(/[<>{}\n\r]/g, "").trim().slice(0, 30);

export async function generateMetadata({ searchParams }: { searchParams: SP }) {
  const p = await searchParams;
  const to = clean(p.to), from = clean(p.from);
  const title = to ? `A Christmas card for ${to} 🎄` : "A Christmas card for you 🎄";
  const description = from ? `From ${from}. Tap to open your dancing Christmas card.` : "Tap to open your dancing Christmas card.";
  return { title, description, robots: { index: false }, openGraph: { title, description, images: [{ url: "/brand/xmas-card-og.jpg", width: 1200, height: 630 }] }, twitter: { card: "summary_large_image", title, description, images: ["/brand/xmas-card-og.jpg"] } };
}

export default async function CardPage({ searchParams }: { searchParams: SP }) {
  const p = await searchParams;
  const x = await xmasPublic();
  const d = Math.max(0, Math.min(5, Number(p.d) || 0));
  const m = Math.max(0, Math.min(2, Number(p.m) || 0));
  const c = /^[a-z-]{3,30}$/.test(p.c ?? "") ? p.c : undefined;
  return <CardView to={clean(p.to)} from={clean(p.from)} msg={m} d={d} c={c} promo={x.card} />;
}
