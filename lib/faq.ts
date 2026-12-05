// Shopper FAQ, built from the live settings so answers never drift from the policies (delivery fee, free
// delivery threshold, zones, payment, returns, club, price match, SuperScan). Used by /faq/, its FAQPage data
// and /llms.txt. Every answer is a plain fact about SuperYou: no medical claims, no comparisons with other shops.
import { getSettings } from "@/lib/site-store";
import { getGrowth } from "@/lib/growth-store";

export type Faq = { q: string; a: string };

export async function shopFaq(): Promise<Faq[]> {
  const [s, g] = await Promise.all([getSettings(), getGrowth()]);
  const d = s.delivery;
  const fees = d.zones.map((z) => z.fee).filter((f): f is number => typeof f === "number");
  const feeText = fees.length && Math.min(...fees) !== Math.max(...fees) ? `$${Math.min(...fees)} to $${Math.max(...fees)} depending on the area` : `$${fees[0] ?? d.fee}`;
  const zones = d.zones.map((z) => z.name).join(", ");
  const w = (s.store.whatsapp ?? "").replace(/\D/g, "");
  const phone = w.startsWith("961") && w.length === 11 ? `+961 ${w.slice(3, 5)} ${w.slice(5, 8)} ${w.slice(8)}` : w ? `+${w}` : "";
  const out: Faq[] = [
    { q: "Are SuperYou products original?", a: "Yes. Every product is original and sealed, from licensed suppliers. We never sell testers, copies or repackaged products." },
    { q: "Do you deliver all over Lebanon?", a: `Yes. We deliver to every area of Lebanon: ${zones}.` },
    { q: "How much is delivery?", a: `Delivery is ${feeText}, and free on orders over $${d.freeThreshold}.` },
    { q: "How long does delivery take?", a: `Usually ${d.estimate || "2–5 working days"}. You get updates on WhatsApp or by email as your order is prepared and sent.` },
    { q: "How do I pay?", a: "Cash on delivery: pay the driver in USD or LBP when your order arrives. Nothing is charged in advance. Any other payment options are shown at checkout." },
    { q: "Can I return a product?", a: "Yes. Unopened, unused products in their original packaging and seal can be returned within 7 days of delivery. If you got the wrong item or it arrived damaged, tell us within 48 hours with a photo and we replace it or refund you in full. For hygiene reasons, opened skin care, make-up, fragrance, hair care, medicines and supplements can't be returned unless faulty." },
    { q: "Do you deliver outside Lebanon?", a: "Not for now: SuperYou delivers inside Lebanon only." },
    { q: "How do I track my order?", a: "Your order confirmation has a link to your order page with its status. We also send updates on WhatsApp or by email when it ships." },
  ];
  if (s.store.waChat && phone) out.push({ q: "Can a pharmacist help me choose?", a: `Yes, for free. Message us on WhatsApp (${phone}) with your skin type or concern and we suggest products and a routine.` });
  if (g.priceMatch?.enabled) out.push({ q: "What if I find a product cheaper elsewhere?", a: "Send us the link or a photo of the price. On products marked SuperPrice we match the price or go cheaper, subject to the SuperPrice terms." });
  if (g.club?.enabled) out.push({ q: `What is ${g.club.name}?`, a: `Our free loyalty club: you earn points on every order, and every ${g.club.rewardPoints} points become a $${g.club.rewardValue} voucher sent on WhatsApp.` });
  if (g.skinScan?.enabled) out.push({ q: "What is SuperScan?", a: "A free skin analysis on your phone camera. It reads your skin type and main concerns and suggests a morning and evening routine with products we have in stock. It is not a medical diagnosis." });
  out.push({ q: "Do you have a physical shop?", a: "SuperYou is an online shop: you order on the website and we deliver to your door anywhere in Lebanon." });
  return out;
}
