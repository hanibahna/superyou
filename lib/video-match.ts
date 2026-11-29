import type { VideoItem } from "@/lib/site";

// Which of our own videos (TikTok, Instagram…) belong on a product page, most relevant first.
// A video linked to the product in the Video library always shows. Otherwise the caption has to
// mention the brand, the product's own name, or an ingredient in the product's name.

const GENERIC = new Set(["cream", "serum", "lotion", "cleanser", "gel", "spray", "shampoo", "mask", "with", "for", "and", "the", "skin", "face", "body", "hair", "care", "anti", "plus", "ultra", "intense", "daily", "night", "light", "fluid", "milk", "foam", "wash", "balm", "water", "oil", "eye", "eyes", "dry", "oily", "sensitive", "normal", "spf50", "spf30", "spf"]);
const INGREDIENTS = ["retinol", "retinal", "niacinamide", "vitamin c", "hyaluronic", "salicylic", "glycolic", "azelaic", "ceramide", "collagen", "biotin", "zinc", "magnesium", "omega", "creatine", "protein", "probiotic", "iron", "vitamin d", "melatonin", "peptide", "spf", "sunscreen", "minoxidil", "caffeine", "keratin", "benzoyl", "centella", "panthenol", "squalane", "bakuchiol", "kojic", "tranexamic", "arbutin", "urea", "lactic"];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/#/g, " ").replace(/[^a-z0-9+ ]+/g, " ").replace(/\s+/g, " ").trim();

export function videosForProduct(items: VideoItem[], p: { slug: string; brand: string; name: string; category: string; concerns?: string[] }, limit = 6): VideoItem[] {
  const brand = norm(p.brand), bcompact = brand.replace(/ /g, "");
  const name = norm(p.name);
  const words = name.split(" ").filter((w) => w.length >= 5 && !GENERIC.has(w));
  const actives = INGREDIENTS.filter((i) => name.includes(i));
  const scored = items.filter((v) => v.enabled).map((v) => {
    if (v.products.includes(p.slug)) return { v, s: 100 };
    const t = ` ${norm(v.title)} `, tc = t.replace(/ /g, "");
    let s = 0;
    const brandHit = (brand.length > 2 && (t.includes(` ${brand} `) || tc.includes(bcompact))) || v.brands.some((b) => norm(b) === brand);
    if (brandHit) s += 30;
    const nameHits = words.filter((w) => t.includes(` ${w} `) || (w.length >= 7 && tc.includes(w))).length;
    s += nameHits * 20;
    const activeHits = actives.filter((i) => t.includes(i) || tc.includes(i.replace(/ /g, ""))).length;
    s += activeHits * 15;
    // Same shelf and concern only help a video that already mentions something about the product.
    if (s > 0 && v.categories.includes(p.category)) s += 5;
    if (s > 0 && (p.concerns ?? []).some((c) => v.concerns?.includes(c))) s += 5;
    return { v, s };
  });
  return scored.filter((x) => x.s >= 15).sort((a, b) => b.s - a.s || b.v.addedAt.localeCompare(a.v.addedAt)).slice(0, limit).map((x) => x.v);
}
