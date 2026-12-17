import { BUSINESS, BUSINESS_ADDRESS } from "@/lib/business";

// Marketplace policies (marketplace copy). DRAFT texts written for SuperYou's model: SuperYou sells some
// products itself and lets checked sellers sell others, while SuperYou collects the payment and delivers.
// To be reviewed by a Lebanese lawyer before any real use. Shown with a "draft" notice on the site.

export type Policy = { slug: string; title: string; intro: string; sections: { h: string; p: string[] }[] };
export const POLICY_VERSION = "2026-12-17";

export function policies(cfg: { holdDays: number; returnFee: number; orderFee: number; rates: number[] }): Policy[] {
  const fee = `$${cfg.returnFee.toFixed(2)}`;
  const rateText = cfg.rates.length > 1 ? `${cfg.rates[0]}% to ${cfg.rates[cfg.rates.length - 1]}%` : `${cfg.rates[0] ?? 15}%`;
  return [
    {
      slug: "returns",
      title: "Returns, exchanges and refunds",
      intro: "One policy for everything you buy on SuperYou, whoever sells it. You always deal with SuperYou: we collect the item, check it and refund you.",
      sections: [
        { h: "1. Changed your mind: 10 days", p: [
          "You can return an item within 10 days of delivery if it is unopened, with its seal intact, unused and in its original packaging, with any free gift that came with it.",
          `A return pick-up fee of ${fee} is taken off the refund. The delivery fee you paid is not refunded when you change your mind.`,
          "Some sellers give a longer return window (14 or 30 days). It is shown on the product page under “This offer” and applies to your order.",
          "For hygiene and safety, these cannot be returned once opened or unsealed: skincare, make-up, fragrance, hair and body care, personal-care and hygiene products, medicines and medical devices, supplements and sports nutrition, and baby feeding items. Gift cards, services and bookings cannot be returned.",
        ] },
        { h: "2. Something is wrong with your order", p: [
          "If an item arrives damaged, is the wrong item, is expired or expires within 3 months of delivery, is faulty or is not as described, tell us within 10 days of delivery (within 48 hours for damage or a wrong item) with a photo.",
          "We collect it free of charge and you choose an exchange or a full refund. If you return the whole order, the delivery fee is refunded too.",
        ] },
        { h: "3. Your order hasn't arrived", p: ["If your order hasn't arrived 5 days after you placed it, report it from your order page. We find it or refund you in full."] },
        { h: "4. How to return", p: [
          "Open your order page (the link in your confirmation) and tap “Return an item”, or send us your order number on WhatsApp.",
          "We arrange a pick-up within 2 working days and check the item within 2 working days of collecting it. Please keep the item in its box with any seal intact.",
        ] },
        { h: "5. Refunds", p: [
          "We refund within 7 days of receiving and checking the item: by Whish, as SuperYou credit, or in cash at pick-up for orders paid in cash. Card payments go back to the card.",
          "Exchanges are for another size or shade from the same seller when it is in stock; otherwise we refund.",
        ] },
        { h: "6. Your legal rights", p: ["This policy adds to and does not limit your rights under Lebanese law, including the Consumer Protection Law No. 659/2005."] },
      ],
    },
    {
      slug: "guarantee",
      title: "SuperYou Guarantee",
      intro: "Whoever sells the item, if you pay through SuperYou, SuperYou stands behind your order.",
      sections: [
        { h: "What it covers", p: [
          "Every order paid through SuperYou, for items sold by SuperYou and items sold by other sellers on SuperYou.",
          "You are covered if your order doesn't arrive; if an item arrives damaged, is the wrong item, is expired or expires within 3 months of delivery, is faulty or not as described, or is not genuine; and if a seller doesn't honour a return that this policy allows.",
        ] },
        { h: "How it works", p: [
          "Report the problem from your order page within 30 days of delivery (or of the expected delivery date), or within the seller’s warranty if the offer has one and it is longer.",
          "We may ask the seller to fix it first and give them 2 working days. If it isn't fixed, SuperYou refunds you directly, up to the amount you paid, and settles with the seller afterwards.",
        ] },
        { h: "Genuine products only", p: ["Every seller must buy from authorised distributors and show their invoices on request. If a product sold on SuperYou is not genuine, you get a full refund and the seller is removed."] },
        { h: "If a product harms you", p: ["Stop using it, see a doctor or pharmacist, and contact us with your order number. We help you take your claim to the seller and the manufacturer, and we give them the details they need."] },
        { h: "What it does not cover", p: ["Changing your mind (see the returns policy), products used against their instructions, and normal reactions described on the pack."] },
      ],
    },
    {
      slug: "marketplace-terms",
      title: "Conditions of sale on SuperYou",
      intro: `SuperYou is run by ${BUSINESS.legalName}, ${BUSINESS_ADDRESS}. These conditions apply to every order on SuperYou.`,
      sections: [
        { h: "1. Who sells you the item", p: [
          "Each item shows who sells it. “Sold by SuperYou”: SuperYou is the seller.",
          "“Sold by [seller] · Delivered by SuperYou”: that seller is the seller, and the sale is between you and the seller. SuperYou runs the marketplace, takes your payment on the seller’s behalf, checks that the parcel is sealed and delivers it. SuperYou does not make these products and does not open sealed packs.",
        ] },
        { h: "2. What you are promised", p: [
          "Every product page shows three things. “SuperYou promise”: the same for every item, whoever sells it (genuine sealed products, pay on delivery, 10-day returns, the SuperYou Guarantee). “This product”: rules set by the type of product, such as what can be returned once opened. “This offer”: what the seller of that offer promises, such as the expiry date, where it ships from, the delivery date, and any longer return window or warranty.",
          "A seller can promise more than SuperYou’s minimum, never less. What was shown when you ordered is what applies to your order.",
        ] },
        { h: "3. What sellers must do", p: ["Sellers on SuperYou are licensed pharmacies, registered stores and brands that we check before they can sell. They must sell only genuine products bought from authorised distributors, legally imported and registered where required, stored correctly, within their shelf life and labelled as the law requires, and describe them accurately."] },
        { h: "4. What SuperYou does", p: ["We check each seller’s licence or commercial register before they can sell, watch their performance, make random checks, and remove sellers who break the rules. Our returns policy and the SuperYou Guarantee apply to every order, whoever the seller."] },
        { h: "5. Responsibility", p: [
          "For items sold by other sellers, the seller is responsible for the product: its authenticity, safety, quality, labelling and compliance. SuperYou is responsible for the service it provides (payment, checking the seal and delivery) and for the SuperYou Guarantee.",
          "To the extent the law allows, SuperYou is not liable for the condition, safety or quality of products sold by other sellers beyond the SuperYou Guarantee. Nothing in these conditions limits your rights under Lebanese consumer law or any liability that cannot be excluded by law.",
        ] },
        { h: "6. Prices and payment", p: ["Prices are in US dollars and are set by the seller of each item. You pay SuperYou, cash on delivery or by the other methods shown at checkout; a payment to SuperYou for a seller’s item counts as a payment to that seller."] },
        { h: "7. Product information", p: ["Product details come from manufacturers and sellers. They are not medical advice: read the label, and ask a pharmacist or doctor if you are pregnant, breastfeeding, taking medicines or have a health condition."] },
        { h: "8. Invoices", p: ["Items sold by other sellers are invoiced in the seller’s name; SuperYou issues the invoice on their behalf."] },
        { h: "9. Law and complaints", p: ["These conditions are governed by Lebanese law. Contact us first; you can also contact the Consumer Protection Directorate of the Ministry of Economy and Trade."] },
      ],
    },
    {
      slug: "seller-agreement",
      title: "SuperYou Seller Agreement",
      intro: `Between ${BUSINESS.legalName} (“SuperYou”) and the business that creates a seller account (“the Seller”). Version ${POLICY_VERSION}.`,
      sections: [
        { h: "1. Who can sell", p: ["Licensed pharmacies, and stores and brands registered at the commercial register in Lebanon, that pass SuperYou’s checks (licence or register, identity of the owner or manager, payout account). SuperYou may refuse or end any application."] },
        { h: "2. What you may sell", p: [
          "Only genuine, sealed products bought from authorised distributors or the brand, legally imported and registered with the Ministry of Public Health where required, stored as the maker requires, and labelled as the law requires.",
          "At delivery, products must have at least 6 months before expiry, unless the listing clearly says otherwise and the customer accepted it.",
          "Not allowed: counterfeit or tampered products, prescription medicines, controlled substances, products recalled or banned in Lebanon, and medical claims that the product’s registration does not allow.",
          "You must show your purchase invoices within 2 working days when SuperYou asks.",
        ] },
        { h: "3. Listings, prices, stock and your offer terms", p: [
          "You set your price (including any VAT) and keep stock and expiry dates up to date. Offers show on SuperYou’s product pages; SuperYou may show the lowest in-stock price first and may hide an offer that breaks these rules.",
          "SuperYou’s promise to customers (genuine products, 10-day returns, the SuperYou Guarantee) applies to all your offers. You may add more, such as a 14- or 30-day return window or a warranty, for all your offers or one product. You must honour what was shown when the customer ordered. You may not offer less than SuperYou’s promise.",
        ] },
        { h: "4. Orders", p: ["You pack each order within the preparation time in your settings, in a sealed bag with SuperYou’s label, and hand it to SuperYou’s driver. You may not contact customers directly or use their details for anything except the order."] },
        { h: "5. Fees", p: [`A commission of ${rateText} of the item price by category, and $${cfg.orderFee.toFixed(2)} per parcel for pick-up and packing. No monthly fee. SuperYou gives 30 days’ notice before changing fees.`] },
        { h: "6. Payment", p: [
          "SuperYou collects payment from customers as your payment agent.",
          `Payouts are made every Monday, by bank transfer or Whish, for orders delivered more than ${cfg.holdDays} days earlier, minus commission, fees and any amounts below. You get a statement in Seller Central.`,
        ] },
        { h: "7. Returns and the SuperYou Guarantee", p: [
          "You accept SuperYou’s returns policy and the SuperYou Guarantee, and SuperYou decides claims.",
          "If a customer changes their mind and returns an item, you give back what you were paid for it and the item comes back to you.",
          "If an item was wrong, expired, faulty, not as described or not genuine, you pay the full item price.",
          "If an item was damaged in delivery or lost, SuperYou pays.",
          "SuperYou takes these amounts from your next payouts.",
        ] },
        { h: "8. Product responsibility", p: [
          "You are the seller of your products and are responsible for them: authenticity, safety, quality, storage, labelling, expiry and legal compliance.",
          "You will compensate SuperYou for any claim, fine or cost that comes from your products, your listings or a breach of this agreement, including reasonable legal costs. Product liability insurance is recommended.",
        ] },
        { h: "9. Recalls", p: ["You tell SuperYou within 24 hours of any recall or safety notice on a product you sell. SuperYou may remove offers at once."] },
        { h: "10. Account health", p: ["Keep at least 90% of parcels ready on time and cancellations under 2.5%. SuperYou may pause or close an account that falls short, sells non-genuine products or breaks this agreement, and may hold payouts for open claims for up to 90 days after an account closes."] },
        { h: "11. Data", p: ["Customer details you receive are used only to fulfil orders and are protected under Law No. 81/2018 on electronic transactions and personal data."] },
        { h: "12. Term and law", p: ["Either party may end this agreement with 30 days’ notice in Seller Central. Lebanese law applies."] },
      ],
    },
  ];
}
