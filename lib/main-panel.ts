// Main panel: the big panel at the top of the home page (a "bfhero" section in the landing data).
// Several panels can be saved; one is live. Ready-made ideas for ordinary days live here.
import type { ProductSource, Section } from "@/lib/site";

export type Panel = Extract<Section, { type: "bfhero" }>;
export type PanelIdea = { key: string; name: string; when: string; make: (f: { delivery: string; freeOver: number; primeMonthly: number; primeYearly: number; primeFrom: number }) => Omit<Panel, "id" | "type" | "enabled" | "images" | "cta2" | "href2"> };

const slider = (source: ProductSource) => ({ enabled: true, source, limit: 12, interval: 3.5 });

export const PANEL_IDEAS: PanelIdea[] = [
  {
    key: "everyday", name: "Everyday: who we are", when: "The default on ordinary days. Says what the shop is and why to trust it, with best sellers beside it.",
    make: (f) => ({ eyebrow: "Original beauty & parapharmacy", title: "Reveal the *super* in you", text: `Original skin care, make up, hair and baby favourites. Delivered in ${f.delivery}, paid on delivery.`, badge: `Every product original · Pay on delivery · Free delivery over $${f.freeOver} · Pharmacist advice on WhatsApp`, cta: "Shop best sellers", href: "/shop/", endsAt: "", slider: slider({ kind: "tag", value: "favorite" }) }),
  },
  {
    key: "new", name: "New arrivals", when: "The week new products land. Gives returning visitors a reason to look again.",
    make: () => ({ eyebrow: "New in", title: "Just *dropped*", text: "The newest arrivals in skin care, make up and hair.", badge: "", cta: "Shop new arrivals", href: "/shop/?sort=new", endsAt: "", slider: slider({ kind: "newest", value: "" }) }),
  },
  {
    key: "offers", name: "Offers under $20", when: "End of the month, or any week you want volume. Shows real products on offer with their prices.",
    make: () => ({ eyebrow: "Offers", title: "Favourites *under $20*", text: "Originals on offer, while stock lasts.", badge: "", cta: "Shop the offers", href: "/shop/?sale=1&max=20", endsAt: "", slider: slider({ kind: "sale", value: "" }) }),
  },
  {
    key: "season", name: "Season: winter skin", when: "A change of season. Swap the words for summer (sun care) or back to school.",
    make: () => ({ eyebrow: "Winter skin", title: "Hydration that *lasts*", text: "Richer creams, balms and oils for cold days, picked by our pharmacists.", badge: "", cta: "Shop moisturisers", href: "/shop/?category=skincare&sub=moisturisers", endsAt: "", slider: slider({ kind: "category", value: "skincare" }) }),
  },
  {
    key: "scan", name: "SuperScan", when: "When you want to push the tool no other local shop has. Good for first-time visitors from TikTok and Instagram.",
    make: () => ({ eyebrow: "SuperScan", title: "Your skin, *scanned* in a minute", text: "Take a selfie and get a morning and evening routine built from products in stock.", badge: "", cta: "Scan my skin", href: "/skin-scan/", endsAt: "", slider: slider({ kind: "category", value: "skincare" }) }),
  },
  {
    key: "prime", name: "SuperPrime", when: "A week to grow memberships. The prices are read from your SuperPrime settings when you add it.",
    make: (f) => ({ eyebrow: "SuperPrime", title: "Free delivery, *every order*", text: `Join for $${f.primeMonthly.toFixed(2)} a month${f.primeYearly > 0 ? ` or $${f.primeYearly.toFixed(2)} a year` : ""}. Free delivery on orders from $${f.primeFrom}.`, badge: "", cta: "See SuperPrime", href: "/rewards/", endsAt: "", slider: slider({ kind: "tag", value: "favorite" }) }),
  },
];
