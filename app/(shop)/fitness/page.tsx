import { collectionMembers, toCards } from "@/lib/listing";
import { shopImg } from "@/lib/img-server";
import { FitnessPlanner, type Pick } from "@/components/FitnessPlanner";

export const revalidate = 600;

export async function generateMetadata() {
  return {
    title: "Workout & Supplement Routine",
    description: "A simple weekly workout routine and supplement routine for your goal (build muscle, get lean, endurance or general fitness), with whey, creatine and electrolytes in stock in Lebanon.",
    ...(await (await import("@/lib/seo")).canonical("/fitness/")),
  };
}

// The products the supplement routine suggests: in stock, from each Sports Nutrition sub-collection.
const SUBS = ["protein", "creatine", "pre-workout", "hydration", "amino-acids", "protein-snacks"] as const;

export default async function FitnessPage() {
  const picks: Record<string, Pick[]> = {};
  for (const k of SUBS) {
    const cards = toCards((await collectionMembers(`sports-nutrition/${k}`)).filter((p) => p.inStock));
    // Leave out single sachets and samples (far below the usual price for this kind of product), then prefer
    // products with a photo, then the best rated, then the lower price.
    const prices = cards.map((c) => c.price).sort((x, y) => x - y);
    const median = prices[Math.floor(prices.length / 2)] ?? 0;
    const full = cards.filter((c) => c.price >= median * 0.4);
    cards.splice(0, cards.length, ...(full.length >= 3 ? full : cards));
    cards.sort((a, b) => Number(!!b.image) - Number(!!a.image) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0) || a.price - b.price);
    picks[k] = cards.slice(0, 3).map((c) => ({ slug: c.slug, name: c.name, brand: c.brand, price: c.price, image: shopImg(c.image) ?? "", options: c.variantCount, card: c }));
  }
  return <FitnessPlanner picks={picks} />;
}
