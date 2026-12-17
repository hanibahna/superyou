// The three layers of what a customer is promised on the marketplace copy:
//   1. SuperYou's promise: the same for every item, whoever sells it (enforced on every seller).
//   2. Product rules: set by the type of product (its category): what can be returned once opened, care notes.
//   3. Offer terms: set by each seller on their own offer: price, stock, expiry, where it ships from,
//      preparation time, and anything they add on top (a longer return window, a warranty).
// Sellers may promise more than SuperYou's minimum, never less. Client-safe (no server imports).

export const LEGAL_RETURN_DAYS = 10; // Law 659/2005, art. 55 (distance purchases)

/** Layer 1: SuperYou's promise. */
export const PLATFORM_PROMISE: { title: string; text: string; href?: string }[] = [
  { title: "Genuine, sealed products", text: "Every seller buys from authorised distributors; we check that parcels are sealed." },
  { title: "Pay on delivery", text: "Cash or card at your door. You pay SuperYou, whoever the seller." },
  { title: `Returns within ${LEGAL_RETURN_DAYS} days`, text: "Unopened items, collected by SuperYou.", href: "/policies/returns/" },
  { title: "SuperYou Guarantee", text: "Not received, damaged, wrong, expired or not genuine: we refund you.", href: "/policies/guarantee/" },
];

/** Layer 2: what happens with a product after delivery, by type of product. */
export type ReturnRule = "unopened" | "sealed" | "none";
export type ProductRule = { returns: ReturnRule; note: string; /** Devices and similar: a seller's warranty applies. */ warranty?: boolean };
export const RETURN_RULE_TEXT: Record<ReturnRule, string> = {
  unopened: "Returnable within the return window if unopened and unused, in its original box.",
  sealed: "Returnable only with its seal intact (hygiene). Not returnable once opened.",
  none: "Not returnable once delivered, unless faulty, damaged, wrong or expired.",
};
export const DEFAULT_PRODUCT_RULES: Record<string, ProductRule> = {
  skincare: { returns: "sealed", note: "Patch test new products. Stop use if irritation appears." },
  suncare: { returns: "sealed", note: "Store below 30°C, away from direct sun." },
  makeup: { returns: "sealed", note: "" },
  hair: { returns: "sealed", note: "" },
  body: { returns: "sealed", note: "" },
  fragrance: { returns: "sealed", note: "Flammable. Keep away from heat." },
  nails: { returns: "sealed", note: "Flammable. Keep away from heat." },
  men: { returns: "sealed", note: "" },
  "oral-care": { returns: "sealed", note: "" },
  baby: { returns: "sealed", note: "Check the age on the pack. Feeding items: sealed only." },
  supplements: { returns: "sealed", note: "Food supplement, not a medicine. Do not exceed the daily dose. Keep away from children. Ask a doctor if pregnant, breastfeeding or on medication." },
  health: { returns: "unopened", note: "Medical devices: read the instructions. Ask a pharmacist if unsure.", warranty: true },
};
export const DEFAULT_RULE: ProductRule = { returns: "sealed", note: "" };
export const ruleFor = (rules: Record<string, ProductRule> | undefined, category: string): ProductRule => rules?.[category] ?? DEFAULT_PRODUCT_RULES[category] ?? DEFAULT_RULE;

/** Layer 3: what a seller adds on their offer (never below SuperYou's minimum). */
export type OfferTerms = { returnDays: number; warrantyMonths: number };
export const RETURN_DAY_CHOICES = [10, 14, 30] as const;
export const cleanTerms = (t: Partial<OfferTerms> | undefined): OfferTerms => ({
  returnDays: Math.max(LEGAL_RETURN_DAYS, Math.min(60, Math.round(Number(t?.returnDays) || LEGAL_RETURN_DAYS))),
  warrantyMonths: Math.max(0, Math.min(36, Math.round(Number(t?.warrantyMonths) || 0))),
});
/** An offer's own terms, else the seller's defaults, else SuperYou's minimum. */
export const termsFor = (offer: Partial<OfferTerms> | undefined, seller: Partial<OfferTerms> | undefined): OfferTerms =>
  cleanTerms({ returnDays: offer?.returnDays ?? seller?.returnDays, warrantyMonths: offer?.warrantyMonths ?? seller?.warrantyMonths });
