// Questions and answers for category pages (/shop/<category>/) and concern pages (/shop/?concern=…).
// Shown under the products and marked up for search engines and AI assistants (FAQPage).
// Rules: short, true, practical. No medical claims: what a product type is for and how to choose it,
// never what it treats or cures. Supplements and medical concerns are left out on purpose.

export type QA = { q: string; a: string };

export const CATEGORY_FAQ: Record<string, { title: string; qa: QA[] }> = {
  skincare: {
    title: "Skincare in Lebanon: questions and answers",
    qa: [
      { q: "What is a simple skincare routine?", a: "Three steps cover most of it: a gentle cleanser, a moisturiser that suits your skin type and a sunscreen every morning. Add a serum later if you want to target one thing, such as dullness or dryness." },
      { q: "How do I know my skin type?", a: "Wash your face, wait an hour and look: shiny all over usually means oily, tight or flaky means dry, shiny only on the forehead, nose and chin means combination, and stinging or redness with many products means sensitive." },
      { q: "Which skincare brands does SuperYou sell?", a: "Pharmacy and dermo-cosmetic brands such as La Roche-Posay, CeraVe, Bioderma, Avène, Vichy, Eucerin, Uriage and The Ordinary, plus Korean skincare. All products are original and sealed." },
    ],
  },
  suncare: {
    title: "Sunscreen in Lebanon: questions and answers",
    qa: [
      { q: "What SPF should I use every day in Lebanon?", a: "SPF 50 is a good daily choice in Lebanon's strong sun, all year round. Apply it as the last step of your morning routine and again every two hours when you're outdoors." },
      { q: "Which sunscreen is best for oily skin?", a: "Look for fluid, gel or 'matte' textures labelled non-comedogenic. They feel light and don't add shine." },
      { q: "How much sunscreen should I put on my face?", a: "About two finger-lengths of sunscreen for the face and neck. Using less gives less protection than the SPF on the pack." },
      { q: "Do I need sunscreen when it's cloudy or I'm indoors?", a: "UV light passes through clouds and windows, so daily sunscreen still makes sense on cloudy days and near windows." },
    ],
  },
  makeup: {
    title: "Makeup in Lebanon: questions and answers",
    qa: [
      { q: "How do I choose the right foundation shade online?", a: "Match it to your jawline, not your hand, and check the undertone: warm (golden), cool (pink) or neutral. Our shade finder and our team on WhatsApp can help you choose." },
      { q: "Is the makeup at SuperYou original?", a: "Yes. Every product is original and sealed, from licensed suppliers. We don't sell testers or copies." },
    ],
  },
  hair: {
    title: "Hair care in Lebanon: questions and answers",
    qa: [
      { q: "How do I choose a shampoo for my hair type?", a: "Choose by your scalp first (oily, dry or sensitive) and then by your lengths (coloured, curly, damaged or fine). A conditioner or mask on the lengths only keeps the roots light." },
      { q: "How often should I use a hair mask?", a: "Once or twice a week for dry, coloured or damaged hair, in place of your conditioner." },
      { q: "Which hair care brands does SuperYou sell?", a: "Pharmacy and salon brands such as Klorane, René Furterer, Ducray, Vichy Dercos, Phyto, Kérastase, Revuele and more, all original and sealed." },
    ],
  },
  body: {
    title: "Body care in Lebanon: questions and answers",
    qa: [
      { q: "How do I choose a body moisturiser?", a: "Light lotions suit normal skin and hot weather; richer creams and balms suit dry skin and winter. Apply on slightly damp skin after the shower." },
      { q: "Can I use my face products on my body?", a: "You can, but body products come in bigger sizes and are made for thicker skin, so they're better value for the body." },
    ],
  },
  baby: {
    title: "Baby care in Lebanon: questions and answers",
    qa: [
      { q: "What should I look for in baby skincare?", a: "Gentle, fragrance-free formulas made for babies, in small ranges: a mild wash, a moisturiser and a nappy cream are enough for most babies." },
      { q: "Do you sell bottles, teats and pacifiers?", a: "Yes, from brands such as Philips Avent, Dr. Brown's, Chicco, Tommee Tippee and Canpol Babies. Check the age on the pack (0m+, 3m+, 6m+) when choosing teats and pacifiers." },
      { q: "Is SuperYou baby care original?", a: "Yes. Every product is original and sealed, from licensed suppliers." },
    ],
  },
  men: {
    title: "Men's care in Lebanon: questions and answers",
    qa: [
      { q: "What is a simple skincare routine for men?", a: "A face wash, a moisturiser (with SPF in the morning) and a soothing balm after shaving. That's two minutes a day." },
      { q: "How do I avoid razor bumps?", a: "Shave with the grain using a sharp blade and a shaving gel, moisturise afterwards, and exfoliate gently a few times a week." },
    ],
  },
  fragrance: {
    title: "Fragrance in Lebanon: questions and answers",
    qa: [
      { q: "What is the difference between eau de parfum and eau de toilette?", a: "Eau de parfum has more fragrance oil, so it usually lasts longer and smells stronger. Eau de toilette is lighter and fresher." },
      { q: "Are the fragrances at SuperYou original?", a: "Yes. Every fragrance is original and sealed. We never sell testers, decants or copies." },
    ],
  },
};

export const CONCERN_FAQ: Record<string, { title: string; qa: QA[] }> = {
  "acne": {
    title: "Blemish-prone skin: questions and answers",
    qa: [
      { q: "What skincare suits blemish-prone skin?", a: "A gentle foaming or gel cleanser, a light non-comedogenic moisturiser and a fluid sunscreen. Ingredients often used in these ranges include salicylic acid, niacinamide and zinc." },
      { q: "Should I stop moisturising if I have blemishes?", a: "No. Harsh, drying products can make skin feel worse; a light moisturiser keeps it comfortable. For severe or painful breakouts, see a dermatologist." },
    ],
  },
  "oily-skin": {
    title: "Oily skin: questions and answers",
    qa: [
      { q: "How do I control shine on oily skin?", a: "Cleanse gently twice a day, use a light oil-free moisturiser and a matte sunscreen, and use a clay mask once or twice a week on the oilier zones." },
      { q: "Does oily skin need a moisturiser?", a: "Yes. A light gel moisturiser keeps the skin balanced and can reduce the urge to over-cleanse." },
    ],
  },
  "dryness": {
    title: "Dry skin: questions and answers",
    qa: [
      { q: "What helps dry skin feel comfortable?", a: "A creamy, soap-free cleanser, a rich moisturiser with ceramides, glycerin or shea butter, and lukewarm rather than hot water. Apply moisturiser on slightly damp skin." },
      { q: "Why is my skin drier in winter?", a: "Cold air outside and heating inside take moisture from the skin. Switching to a richer cream in winter usually helps." },
    ],
  },
  "sensitive": {
    title: "Sensitive skin: questions and answers",
    qa: [
      { q: "How do I choose products for sensitive skin?", a: "Pick short, fragrance-free formulas from ranges made for sensitive skin, and introduce one new product at a time." },
      { q: "How do I test a new product?", a: "Apply a little on the side of the neck or inner arm for a few days before using it on your face. Stop if it stings, itches or turns red." },
    ],
  },
  "anti-aging": {
    title: "Anti-ageing skincare: questions and answers",
    qa: [
      { q: "What is the most important anti-ageing product?", a: "A daily sunscreen: sun exposure is the main cause of visible skin ageing. Then add a serum such as vitamin C in the morning or retinol in the evening." },
      { q: "When should I start using retinol?", a: "Many people start in their mid-20s to 30s. Begin with a low strength two or three evenings a week, use sunscreen every day, and avoid retinoids during pregnancy and breastfeeding." },
    ],
  },
  "pigmentation": {
    title: "Dark spots and uneven tone: questions and answers",
    qa: [
      { q: "What helps with the look of dark spots?", a: "Daily SPF 50 matters most, because sun makes spots darker. Ranges for uneven tone often use vitamin C, niacinamide, azelaic acid or alpha arbutin." },
      { q: "How long until I see a difference?", a: "Usually several weeks of daily use. Keep using sunscreen, or the spots can come back." },
    ],
  },
  "dandruff": {
    title: "Flaky scalp: questions and answers",
    qa: [
      { q: "How do I use an anti-dandruff shampoo?", a: "Massage it into the scalp, leave it on for a minute or two before rinsing, and use it two or three times a week, alternating with a gentle shampoo." },
    ],
  },
  "damaged-hair": {
    title: "Damaged hair: questions and answers",
    qa: [
      { q: "How do I care for damaged or dry hair?", a: "Use a gentle shampoo, a conditioner every wash, a mask once a week and a heat protector before blow-drying or straightening. Regular trims help with split ends." },
    ],
  },
  "curly-hair": {
    title: "Curly hair: questions and answers",
    qa: [
      { q: "What products do curly hair need?", a: "A gentle shampoo, a rich conditioner and a leave-in cream or gel to define curls. Many people with curls wash less often and avoid brushing dry hair." },
    ],
  },
  "colored-hair": {
    title: "Coloured hair: questions and answers",
    qa: [
      { q: "How do I keep hair colour from fading?", a: "Use shampoo and conditioner made for coloured hair, wash with lukewarm water, and protect hair from heat and sun." },
    ],
  },
};
