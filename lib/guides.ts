// Buying guides (/guides/<slug>/): short, factual help for the questions people ask Google and AI assistants
// ("best sunscreen in Lebanon", "skincare for acne-prone skin"…). Each guide: how to choose, a simple routine,
// a few FAQs, and live in-stock picks from the shop (the products change with the catalog; the advice doesn't).
// Cosmetic guidance only: no medical claims, and a nudge to see a doctor where that's the right answer.
import type { ShopQuery } from "@/lib/listing";

export type Guide = {
  slug: string;
  title: string; // the page heading
  short: string; // card / list label
  description: string; // meta description (≤ 160)
  intro: string;
  choose: string[]; // how to choose
  routine?: string[]; // a simple routine
  faq: { q: string; a: string }[];
  query: ShopQuery; // live picks
  shopHref: string;
  updated: string; // YYYY-MM-DD, when the advice was last reviewed
};

export const GUIDES: Guide[] = [
  {
    slug: "best-sunscreen-lebanon",
    title: "How to choose a sunscreen for Lebanon's sun",
    short: "Sunscreen",
    description: "SPF, UVA/UVB, textures for oily, dry and sensitive skin, and how much to apply: a short guide, with original sunscreens in stock in Lebanon.",
    intro: "Lebanon gets strong sun for most of the year, even on cloudy days, so a daily sunscreen is the single most useful step in any routine. The right one is the one you're happy to wear every morning.",
    choose: [
      "SPF 50 for everyday use in Lebanon; SPF 30 is the minimum.",
      "Look for broad-spectrum or a UVA logo: UVA ages the skin, UVB burns it.",
      "Oily or acne-prone skin: fluid, gel or 'oil-free / non-comedogenic' textures.",
      "Dry skin: creams or lotions with added moisturisers.",
      "Sensitive skin or children: mineral (zinc oxide, titanium dioxide) or 'for sensitive skin' formulas, fragrance-free.",
      "Tinted sunscreens can replace a light foundation and help with visible light.",
    ],
    routine: ["Apply as the last step of your morning routine, before make-up.", "Use about two finger-lengths for the face and neck.", "Reapply every 2 hours outdoors, and after swimming or sweating."],
    faq: [
      { q: "Do I need sunscreen in winter or indoors?", a: "If you sit near windows or go out during the day, yes: UVA passes through clouds and glass. A daily SPF is the simplest habit." },
      { q: "Is SPF in make-up enough?", a: "Usually not: you would need far more foundation than anyone applies to reach the SPF on the label. Use a sunscreen underneath." },
      { q: "Mineral or chemical sunscreen?", a: "Both protect well. Mineral filters suit sensitive skin and children; newer chemical filters feel lighter. Pick the texture you'll wear every day." },
    ],
    query: { category: "suncare" },
    shopHref: "/shop/?category=suncare",
    updated: "2026-12-05",
  },
  {
    slug: "skincare-acne-prone-skin",
    title: "Skincare for acne-prone and blemish-prone skin",
    short: "Acne-prone skin",
    description: "Cleansers, moisturisers and sunscreens for blemish-prone skin, which ingredients to look for, and a simple routine. Original products, delivered across Lebanon.",
    intro: "Blemish-prone skin does best with a short, gentle routine used every day, not harsh scrubs. The aim is clean pores, a calm skin barrier and daily sun protection.",
    choose: [
      "A gentle foaming or gel cleanser, morning and evening.",
      "Ingredients often used for blemish-prone skin: salicylic acid, niacinamide, azelaic acid, zinc.",
      "A light moisturiser labelled non-comedogenic: skipping moisturiser often makes skin oilier.",
      "An oil-free sunscreen every morning, especially when using exfoliating products.",
      "Introduce one new active at a time, a few evenings a week at first.",
    ],
    routine: ["Morning: cleanser, light moisturiser, oil-free SPF 50.", "Evening: cleanser, a targeted serum or gel, moisturiser.", "Once or twice a week: a gentle exfoliant, not on the same night as other strong actives."],
    faq: [
      { q: "When should I see a doctor?", a: "If spots are painful, deep, leave marks or scars, or don't improve after about 3 months of a consistent routine, see a dermatologist." },
      { q: "Should I stop moisturising if my skin is oily?", a: "No. Use a lighter, non-comedogenic moisturiser instead; dehydrated skin can produce more oil." },
    ],
    query: { concern: ["acne"] },
    shopHref: "/shop/?concern=acne",
    updated: "2026-12-05",
  },
  {
    slug: "skincare-dry-skin",
    title: "Skincare for dry and dehydrated skin",
    short: "Dry skin",
    description: "How to choose a cleanser, serum and moisturiser for dry or tight skin, ingredients that help, and a simple routine. Original products in stock in Lebanon.",
    intro: "Dry skin lacks oil; dehydrated skin lacks water. Most people with tight, flaky or rough skin need both: a gentle cleanse, water-binding ingredients and a richer moisturiser to hold them in.",
    choose: [
      "A cream, milk or oil cleanser instead of foaming gels.",
      "Hydrating ingredients: hyaluronic acid, glycerin, panthenol, urea (low %).",
      "Barrier-repairing ingredients: ceramides, cholesterol, fatty acids, shea butter.",
      "A richer cream at night; a lighter cream plus SPF in the morning.",
      "Short, lukewarm showers and a body cream straight after.",
    ],
    routine: ["Morning: gentle cleanse or water only, hydrating serum, moisturiser, SPF.", "Evening: cream cleanser, serum on damp skin, richer cream or balm."],
    faq: [
      { q: "Why is my skin dry in winter?", a: "Cold air and indoor heating lower humidity and pull water from the skin. Switch to a richer cream and a gentler cleanser in the cold months." },
      { q: "Is very dry, itchy skin always just dryness?", a: "Not always. If it is red, cracked, very itchy or doesn't improve, ask a doctor: it can be eczema or another skin condition." },
    ],
    query: { concern: ["dryness"] },
    shopHref: "/shop/?concern=dryness",
    updated: "2026-12-05",
  },
  {
    slug: "skincare-sensitive-skin",
    title: "Skincare for sensitive and reactive skin",
    short: "Sensitive skin",
    description: "Fragrance-free cleansers, soothing creams and gentle sunscreens for sensitive skin, what to avoid, and how to try new products. Delivered across Lebanon.",
    intro: "Sensitive skin stings, flushes or itches easily. Fewer products, fewer ingredients and patience with anything new usually make the biggest difference.",
    choose: [
      "Fragrance-free and alcohol-free formulas with short ingredient lists.",
      "Soothing ingredients: panthenol, allantoin, centella, thermal water, niacinamide (low %).",
      "Mineral sunscreens tend to sting less than some chemical filters.",
      "Avoid scrubs and strong acids; introduce one new product at a time.",
      "Patch-test new products behind the ear or on the inner arm for a few days.",
    ],
    routine: ["Morning: rinse or gentle cleanser, soothing moisturiser, mineral SPF.", "Evening: gentle cleanser, the same moisturiser or a richer soothing balm."],
    faq: [
      { q: "What should I do if a product burns?", a: "Rinse it off with cool water and stop using it. If redness or swelling lasts, see a doctor or pharmacist." },
      { q: "Is redness the same as sensitive skin?", a: "Not always. Persistent redness on the cheeks and nose can be rosacea, which a dermatologist can confirm and treat." },
    ],
    query: { concern: ["sensitive"] },
    shopHref: "/shop/?concern=sensitive",
    updated: "2026-12-05",
  },
  {
    slug: "dark-spots-pigmentation",
    title: "Skincare for dark spots and uneven skin tone",
    short: "Dark spots",
    description: "Ingredients for dark spots and uneven tone, why sunscreen matters most, and a simple routine. Original brightening products in stock in Lebanon.",
    intro: "Dark spots from sun, old blemishes or hormones fade slowly and come back fast without sun protection. A daily SPF plus one or two brightening ingredients, used for a few months, is the usual approach.",
    choose: [
      "SPF 50 every day comes first: without it, brightening products can't keep up.",
      "Brightening ingredients: vitamin C, niacinamide, azelaic acid, tranexamic acid, alpha arbutin, retinoids.",
      "Tinted sunscreens with iron oxides also help with visible light.",
      "Give a product 8–12 weeks before judging it.",
      "Avoid picking at spots: it leaves more marks.",
    ],
    routine: ["Morning: cleanser, vitamin C or niacinamide serum, moisturiser, SPF 50 (tinted if you like).", "Evening: cleanser, a brightening serum or retinoid a few nights a week, moisturiser."],
    faq: [
      { q: "What about melasma or spots during pregnancy?", a: "Melasma is stubborn and hormone-related; see a dermatologist. During pregnancy, ask your doctor before using retinoids or other strong actives." },
      { q: "When should I worry about a spot?", a: "If a spot changes shape or colour, grows, bleeds or itches, have a doctor look at it." },
    ],
    query: { concern: ["pigmentation"] },
    shopHref: "/shop/?concern=pigmentation",
    updated: "2026-12-05",
  },
  {
    slug: "anti-aging-skincare",
    title: "Anti-ageing skincare: where to start",
    short: "Anti-ageing",
    description: "Sunscreen, retinoids, vitamin C and peptides explained simply, with an easy routine. Original anti-ageing skincare, delivered across Lebanon.",
    intro: "Most visible skin ageing comes from the sun. Daily SPF, a night-time retinoid and a good moisturiser cover most of what skincare can do; everything else is a bonus.",
    choose: [
      "Daily SPF 50: the most effective anti-ageing step there is.",
      "A retinoid (retinol, retinal) at night, starting 2–3 nights a week.",
      "Vitamin C in the morning for brightness and antioxidant support.",
      "Peptides, ceramides and hyaluronic acid to keep skin plump and comfortable.",
      "Eye creams are optional; your face moisturiser and SPF can go around the eyes too.",
    ],
    routine: ["Morning: cleanser, vitamin C serum, moisturiser, SPF 50.", "Evening: cleanser, retinoid (on alternate nights at first), moisturiser."],
    faq: [
      { q: "At what age should I start?", a: "Sunscreen at any age. Retinoids and other actives are usually started in your mid-20s to 30s, or when you start to notice changes." },
      { q: "Can I use retinol while pregnant?", a: "Retinoids are generally avoided during pregnancy and breastfeeding. Ask your doctor what to use instead." },
    ],
    query: { concern: ["anti-aging"] },
    shopHref: "/shop/?concern=anti-aging",
    updated: "2026-12-05",
  },
  {
    slug: "hair-fall-thinning-hair",
    title: "Care for hair fall and thinning hair",
    short: "Hair fall",
    description: "Shampoos, serums and supplements for hair fall and thinning hair, what to expect, and when to see a doctor. Original products in stock in Lebanon.",
    intro: "Losing some hair every day is normal. Sudden or heavy shedding often follows stress, illness, diet changes or hormones, and usually settles within months. Gentle care and scalp products can support thicker-looking hair meanwhile.",
    choose: [
      "A gentle shampoo for fragile or thinning hair; avoid very hot water and tight hairstyles.",
      "Leave-on scalp serums or lotions, used daily for at least 3 months.",
      "Food supplements for hair contain vitamins and minerals; they are not a substitute for a varied diet.",
      "Protect lengths with a conditioner on the ends only.",
    ],
    faq: [
      { q: "When should I see a doctor?", a: "If hair falls out in patches, very suddenly, with scalp pain or redness, or if shedding lasts more than 3–6 months, see a doctor or dermatologist: iron, thyroid or hormone causes are common and treatable." },
      { q: "How long before I see a difference?", a: "Hair grows slowly: give any routine at least 3 months." },
    ],
    query: { concern: ["hair-loss"] },
    shopHref: "/shop/?concern=hair-loss",
    updated: "2026-12-05",
  },
  {
    slug: "dandruff-itchy-scalp",
    title: "Shampoos for dandruff and itchy scalp",
    short: "Dandruff",
    description: "How anti-dandruff shampoos work, which ingredients to look for and how to use them. Original anti-dandruff care, delivered across Lebanon.",
    intro: "Flakes and itching usually come from an overgrowth of a normal scalp yeast. Anti-dandruff shampoos used the right way usually help within a few weeks.",
    choose: [
      "Ingredients to look for: ketoconazole, zinc pyrithione, piroctone olamine, selenium sulfide, salicylic acid.",
      "Leave the shampoo on the scalp for 3–5 minutes before rinsing.",
      "Use it 2–3 times a week, alternating with your usual shampoo.",
      "Once clear, keep using it about once a week to stop flakes coming back.",
    ],
    faq: [
      { q: "When is it more than dandruff?", a: "Thick, red, crusty patches, flaking beyond the hairline or no improvement after a month can be psoriasis or dermatitis: see a doctor." },
    ],
    query: { concern: ["dandruff"] },
    shopHref: "/shop/?concern=dandruff",
    updated: "2026-12-05",
  },
  {
    slug: "damaged-dry-hair",
    title: "Care for damaged, dry and coloured hair",
    short: "Damaged hair",
    description: "Masks, conditioners, oils and heat protection for dry, coloured or damaged hair, and a simple routine. Original hair care in stock in Lebanon.",
    intro: "Colour, bleach, heat and sun leave hair dry, rough and prone to breaking. Damage can't be reversed, but the right care makes lengths softer, shinier and stronger-looking until they grow out.",
    choose: [
      "A gentle, sulfate-free shampoo, especially for coloured hair.",
      "Conditioner every wash, and a mask once or twice a week.",
      "Bond-repair treatments for bleached or chemically treated hair.",
      "A heat protectant every time you blow-dry, straighten or curl.",
      "A few drops of oil or a leave-in on the ends to smooth frizz.",
    ],
    routine: ["Wash: gentle shampoo on the scalp, conditioner on lengths.", "Weekly: mask or bond treatment for 5–10 minutes.", "Styling: leave-in or heat protectant, then oil on the ends."],
    faq: [
      { q: "How often should I trim damaged hair?", a: "Every 8–12 weeks keeps split ends from travelling up the hair." },
    ],
    query: { concern: ["damaged-hair"] },
    shopHref: "/shop/?concern=damaged-hair",
    updated: "2026-12-05",
  },
  {
    slug: "baby-skincare-essentials",
    title: "Baby skincare essentials",
    short: "Baby skincare",
    description: "What a baby really needs: gentle wash, moisturiser, nappy cream and sun protection, how to choose them, and products in stock in Lebanon.",
    intro: "Babies need very few products. Gentle, fragrance-free basics made for babies cover almost everything; less is more for young, delicate skin.",
    choose: [
      "A mild, soap-free wash made for babies; a bath 2–3 times a week is enough for newborns.",
      "A fragrance-free moisturiser for dry patches.",
      "A barrier cream (zinc oxide) at every nappy change to protect against redness.",
      "Keep babies under 6 months out of direct sun; after that, a mineral sunscreen for babies.",
      "Choose products tested on babies and labelled for their age.",
    ],
    faq: [
      { q: "When should I see the paediatrician?", a: "For a rash with fever, oozing or crusted skin, nappy rash that doesn't improve in a few days, or very dry, itchy patches that could be eczema." },
    ],
    query: { category: "baby" },
    shopHref: "/shop/?category=baby",
    updated: "2026-12-05",
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
