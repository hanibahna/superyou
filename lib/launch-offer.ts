// Website launch offer pop-up: 30% off Avène, A-Derma, Ducray and René Furterer.
// Shows on the first page of a visit until ENDS_AT, with these products addable to the bag from the pop-up.
// Prices come from the live catalogue (the 30% promotion itself is set in Admin → Promotions).

export const LAUNCH_OFFER = {
  id: "launch30-2026-12",
  endsAt: "2026-12-15T21:00:00+02:00", // 3 days from 12 Dec 2026, 21:00 Beirut
  slugs: [
    "anaphase-shampoo",
    "cleanance-soap-free-cleansing-gel-with-gift",
    "exomega-control-emollient-shower-oil",
    "volumea-volumizing-shampoo",
    "cleanance-comedomed-1",
    "neoptide-expert",
  ],
};

export const launchOfferLive = (now = Date.now()) => now < Date.parse(LAUNCH_OFFER.endsAt);

/** The offer's products as shop cards (in stock only), in the order above. Server only. */
export async function launchOfferItems() {
  if (!launchOfferLive()) return [];
  const [{ liveProducts }, { toCards }] = await Promise.all([import("@/lib/pricing"), import("@/lib/listing")]);
  const live = await liveProducts();
  const want = new Set(LAUNCH_OFFER.slugs);
  const cards = toCards(live.list.filter((p) => want.has(p.slug)));
  return LAUNCH_OFFER.slugs.map((s) => cards.find((c) => c.slug === s)).filter((c): c is NonNullable<typeof c> => !!c && c.inStock);
}
