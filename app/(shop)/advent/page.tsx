import { notFound } from "next/navigation";
import { getGrowth } from "@/lib/growth-store";
import { Advent } from "./Advent";
import { money } from "@/lib/format";

export async function generateMetadata() {
  return { title: 'Beauty advent calendar', description: 'The SuperYou beauty advent calendar: a new offer every day on skincare, make-up and fragrance.', ...(await (await import("@/lib/seo")).canonical('/advent/')) };
}

export const dynamic = "force-dynamic";

export default async function AdventPage() {
  const g = await getGrowth();
  if (!g.advent.enabled) notFound();
  // Today in Beirut decides which doors are open; future doors' contents never leave the server.
  const now = new Date(Date.now() + 2 * 3600e3);
  const today = now.getUTCFullYear() > g.advent.year || (now.getUTCFullYear() === g.advent.year && now.getUTCMonth() === 11) ? (now.getUTCFullYear() > g.advent.year ? 99 : now.getUTCDate()) : 0;
  // Christmas mode: a door left empty in the admin shows a real offer from the shop (a product already on
  // sale), a different one each day, brands mixed.
  const { getXmas } = await import("@/lib/xmas-store");
  const { isLive } = await import("@/lib/xmas");
  const x = await getXmas();
  let picks: { title: string; text: string; href: string; image: string }[] = [];
  if (isLive(x) && x.adventAuto) {
    const { cardsFor } = await import("@/lib/listing");
    const cards = (await cardsFor({ kind: "sale", value: "" }, 400, "discount").catch(() => [])).filter((c) => c.image && c.compareAt && c.compareAt > c.price);
    const seen = new Set<string>();
    for (const c of cards) {
      if (seen.has(c.brand)) continue;
      seen.add(c.brand);
      const pct = Math.round((1 - c.price / c.compareAt!) * 100);
      picks.push({ title: `${c.brand}: ${pct}% off`, text: `${c.name}, now ${money(c.price)} (was ${money(c.compareAt!)}).`, href: `/products/${c.slug}/`, image: c.image! });
      if (picks.length >= 24) break;
    }
    picks = picks.sort((a, b) => a.href.localeCompare(b.href)); // stable order, not just "biggest first"
  }
  const doors = g.advent.doors.map((d, i) => {
    const empty = !d.title.trim() && !d.text.trim() && !d.code.trim();
    const filled = empty && picks.length ? { ...d, ...picks[i % picks.length], code: "" } : d;
    return d.day <= today ? { ...filled, open: true } : { day: d.day, title: "", text: "", code: "", href: "", image: "", open: false };
  });
  const wa = (await import("@/lib/waprice")).waNumber();
  return <Advent title={g.advent.title} intro={g.advent.intro} doors={doors} today={today} year={g.advent.year} wa={today > 24 ? "" : wa} />;
}
