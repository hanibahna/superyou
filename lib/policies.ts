import "server-only";

// SuperYou's own policy pages. Pages copied from a supplier's site (their phone number, their
// stores, their notices) are replaced by these. Edit a page in Admin → Settings → Pages to use your
// own wording instead: once it no longer contains supplier details, your text is shown.

import type { Settings } from "@/lib/site";
import { BUSINESS, BUSINESS_ADDRESS } from "@/lib/business";

const money = (n: number) => `$${n % 1 ? n.toFixed(2) : n}`;

/** Supplier names, their phone numbers, stores, and leftover website code. */
export const foreignText = /skin\s*society|neo\s*vitale|950\s*333|5\s*950|hazmieh|dbayeh|@skinsociety|shopify|<div|fragile health situation/i;

export function policyText(slug: string, s: Settings, sub?: { monthly: number; quarterly: number; unlockMonthly: number; unlockQuarterly: number; maxRebate: number; cooldownDays: number }): { title: string; body: string } | null {
  const st = s.store;
  const d = s.delivery;
  const contact = [st.phone && `• Phone / WhatsApp: ${st.phone}`, st.email && `• Email: ${st.email}`].filter(Boolean).join("\n");
  const fees = `Delivery costs ${money(d.fee)}${d.freeThreshold ? ` and is free on orders over ${money(d.freeThreshold)}` : ""}${d.zones.some((z) => z.fee !== undefined) ? " (some areas have their own fee, shown at checkout)" : ""}.`;
  switch (slug) {
    case "about":
      return {
        title: "About us",
        body: `About us
SuperYou is an online beauty and parapharmacy shop in Lebanon: skin care, make up, hair care, baby care, health and supplements from the brands pharmacies carry, delivered to your door anywhere in Lebanon.

Who we are
SuperYou is run by ${BUSINESS.legalName}, a Lebanese company based in ${BUSINESS.locality}, ${BUSINESS.region}.
• Address: ${BUSINESS_ADDRESS}
${contact}
• Opening hours: ${st.openingHours || "Mon–Sat 9:00–19:00"}
Our website was previously at ${BUSINESS.previousDomain}; our email address still uses that name.

How we work
• Original products only, in their original packaging.
• You order on our website, in our app or on WhatsApp, and pay in cash when your order arrives. You don't pay anything up front.
• ${fees} Orders arrive in 2–5 working days.
• Unopened products can be returned within 7 days of delivery (see our return policy).

SuperPrice
Every night we compare our prices with other online shops in Lebanon. When one of them sells the same product for less, we lower ours to match.

Talk to us
Questions about a product, your skin or an order? Message us on WhatsApp or call ${st.phone || "us"} during opening hours and a member of our team will answer.`,
      };
    case "return-policy":
      return {
        title: "Return policy",
        body: `Return policy
We want you to love what you ordered. If something isn't right, we'll make it right.

Wrong, damaged or faulty items
If you received the wrong product, or it arrived damaged or faulty, contact us within 48 hours of delivery with your order number and a photo. We'll replace it or refund you in full, and collect it at no cost to you.

Changed your mind
You can return an unopened, unused product in its original packaging and seal within 7 days of delivery. We refund the product price; the delivery fee is not refunded unless the item was wrong or damaged.

What we can't take back
For hygiene and safety reasons we can't accept returns of opened or used skin care, make up, fragrances, hair care, medicines, supplements, baby feeding items, or anything with a broken seal, unless it is faulty.

How refunds are paid
• Cash on delivery: refunded in cash or as SuperYou store credit (a gift card), your choice.
• Card: refunded to the same card. Banks usually take 5–10 working days to show it.
• Whish: refunded to the same Whish account.

How to start a return
${contact}
Tell us your order number and what you'd like to return.`,
      };
    case "delivery-terms":
      return {
        title: "Delivery terms",
        body: `Delivery terms
We deliver across Lebanon.

Fees and timing
${fees}
${d.estimate}

Paying
You can pay cash on delivery, or online by card or Whish when available at checkout. Please have the exact amount ready for cash orders if you can.

On delivery
Please check your parcel when it arrives. If anything is missing or damaged, tell the driver and contact us within 48 hours.

If we can't reach you
Our driver will call before arriving. If we can't reach you after two attempts, we'll contact you to arrange a new time; a second delivery may be charged.

Questions
${contact}`,
      };
    case "privacy-policy":
      return {
        title: "Privacy policy",
        body: `Privacy policy
This policy explains what personal information SuperYou collects, on our website and in the SuperYou app, and how we use it. SuperYou is run by SuperYou SARL, Fanar, Metn, Lebanon.

What we collect
• Your name, mobile number, email and delivery address when you order or sign up.
• Your orders, reviews, wishlist and SuperYou Club points.
• Your answers when you use our beauty tools (skin scan, shade finder, routine finder).
• Basic technical information (device, pages visited) to keep the shop working and improve it.

How we use it
• To deliver your orders and keep you updated, including by WhatsApp.
• To run SuperYou Club, gift cards and customer service.
• To send offers only if you agreed to receive them. You can stop them at any time by replying STOP or asking us.

WhatsApp and chat
• When you message us on WhatsApp, we keep your WhatsApp number, your WhatsApp profile name and your messages so we can answer you.
• Send START to our WhatsApp number to receive offers, and STOP at any time to stop them. Order updates are separate and continue unless you ask us to stop them.
• If you use the chat on our website, your messages, your name and your WhatsApp number are kept with the chat and passed to our team on WhatsApp so they can reply. If you leave the page before we answer, our team continues the conversation with you on WhatsApp at that number. Your name and number are added to our WhatsApp contacts; we send you offers and promotions only if you tick the consent box, and you can reply STOP at any time.
• WhatsApp is run by Meta, which handles your messages under its own privacy policy.

SuperScan (skin scan) and face data
• SuperScan takes 5 photos of your face to read your skin. They are sent once to our AI provider (Anthropic's Claude) to produce your results, then deleted. SuperYou does not store them, and they are not used to train AI or shared with anyone else.
• In the iPhone app, SuperScan uses the TrueDepth camera's face tracking (ARKit) only to guide you through the scan on screen. This face data stays on your phone: it is never sent, stored or shared, and never used for advertising, identification or any other purpose.
• We keep only the result (skin type and routine), and only if you choose to save it to your account.

AI beauty advisor
The advisor's answers are written by an AI (Anthropic's Claude). What you type is sent to it to answer you; it is not used to train AI. Answers are general beauty advice, not medical advice.

Christmas bell contest
To play for the daily prize you give a scoreboard name and confirm your email address or WhatsApp number with a code. The scoreboard shows only the name. We use your contact only to check it's you and to contact you if you win, and contest data is deleted automatically within about six weeks, except the winners' records.

Reviews
Reviews you write are shown with the name you give. Anyone can report a review; reported reviews are hidden until our team checks them.

Analytics and advertising
Our website uses analytics and advertising tools (Google, Meta, TikTok) to measure visits and our ads. The SuperYou app does not track you across other companies' apps or websites.

Payments
Card payments are handled by our payment provider; SuperYou never sees or stores your full card number.

Sharing
We never sell your information. We share only what's needed with the people who help us serve you: our delivery drivers, payment providers, messaging services (WhatsApp by Meta, email), our hosting and database providers, and our AI provider for SuperScan and the advisor.

Social media
We show videos from our own TikTok, Instagram and YouTube accounts on our shop, using each platform's official player; when you play one, that platform may collect information under its own policy. We read only our own public videos and profile from TikTok, never anyone else's. We share our product catalog (names, photos, prices) with Meta and TikTok so our products can appear on Facebook, Instagram and WhatsApp, and we may use their tools to measure visits from our ads.

Your choices
You can ask us to show, correct or delete your information at any time. In the SuperYou app you can delete your account yourself under Account; this deletes your profile, addresses and saved results.
${contact}`,
      };
    case "terms-conditions":
      return {
        title: "Terms & conditions",
        body: `Terms & conditions
These terms apply when you shop at SuperYou${st.name && st.name !== "SuperYou" ? ` (${st.name})` : ""}.

Products and prices
All products are 100% authentic. Prices are in US dollars and include VAT where applicable. We try to keep stock and prices accurate; if a product is unavailable or a price is shown in error, we'll contact you before delivering and you can cancel.

Orders
Your order is confirmed when we accept it. We may cancel an order if a product is out of stock, a payment fails, or we can't reach you to confirm delivery.

Delivery and returns
See our delivery terms and return policy.

Subscribe & save
Subscription discounts are earned after a number of delivered orders and come with a rebate on those orders. See our Subscribe & save terms for how it works, what counts and when a rebate can be lost.

Offers, gift cards and SuperYou Club
Discount codes, gift cards and Club rewards follow the conditions shown with them. Gift cards are used like money at checkout and can't be exchanged for cash. Points and rewards have no cash value.

Health advice
Advice from our pharmacists and our beauty tools is general guidance and doesn't replace a consultation with your doctor.

Contact
${contact}`,
      };
    case "subscription-terms": {
      const g = sub ?? { monthly: 10, quarterly: 10, unlockMonthly: 3, unlockQuarterly: 2, maxRebate: 15, cooldownDays: 90 };
      return {
        title: "Subscribe & save terms",
        body: `Subscribe & save terms
Subscribe & save delivers the products you choose every 1, 2, 3, 4 or 6 months, and rewards you for staying with us.

How the plan works
• Your orders are placed automatically on the due date and paid on delivery. We remind you on WhatsApp 3 days before each one.
• You can skip a delivery, change products or quantities, change how often, pause or cancel at any time from your private subscription link. There is no minimum period.

How you earn your discount
• Choose delivery every 1, 2, 3, 4 or 6 months. The discount is the same whichever you choose.
• Your first deliveries are at the normal price: ${g.unlockMonthly} deliveries on a monthly plan, or ${g.unlockQuarterly} deliveries on a plan of every 2 months or more.
• Once those orders have been delivered, your discount unlocks: ${Math.max(g.monthly, g.quarterly)}% off every subscription order from then on.
• At the same time you earn a rebate of the same percentage on the subscribed products in the orders already delivered.

How the rebate is used
• The rebate is taken off your next subscription deliveries, up to ${money(g.maxRebate)} per order; any balance carries over to the following deliveries.
• It can only be used on your subscription orders. It can't be exchanged for cash, transferred, or combined into a refund.

What counts
• Only orders that have been delivered (and paid on delivery) count. Skipped deliveries don't count.
• If an order is returned or cancelled, it is removed from the count and the rebate earned on it is taken back. If that brings you below the required number of deliveries, the discount is paused until you reach it again.
• If an order on which you used your rebate is cancelled or returned, that rebate is given back to you.

Cancelling
• If you cancel your subscription, any rebate you haven't used yet is lost.
• If you start a new subscription within ${g.cooldownDays} days of cancelling one, the new subscription still unlocks the ongoing discount but doesn't earn a rebate on its first orders.

Fair use
• One active subscription per phone number for the same product.
• We may cancel a rebate or a subscription in cases of misuse, such as several accounts for the same person or address, repeated returns or orders made only to obtain the discount.
• Subscriptions started before November 2026 keep the discount they started with.

We may change these terms or the discount; changes apply to deliveries placed after we tell you, and never to an order already placed.

Contact
${contact}`,
      };
    }
    default:
      return null;
  }
}
