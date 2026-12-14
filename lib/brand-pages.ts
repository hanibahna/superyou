// Brand landing pages (/brands/<slug>/): one clean, indexable address per brand, with its own title,
// a short factual intro and answers to the questions people ask about buying that brand in Lebanon.
// Pure helpers only (no server imports), so the proxy and client components can build brand links too.

/** "La Roche-Posay" → "la-roche-posay", "Avène" → "avene", "L'Oréal Paris" → "loreal-paris". */
export function brandSlug(name: string) {
  return name
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "brand";
}

/** The brand's page address. */
export const brandHref = (name: string) => `/brands/${brandSlug(name)}/`;

/**
 * Short, factual descriptions of well-known brands (country of origin and what they're known for).
 * No medical claims: what a brand is known for, never what it treats or cures.
 * Brands without an entry get an intro built from the catalogue alone.
 */
export const BRAND_INFO: Record<string, string> = {
  "avene": "Avène is a French dermo-cosmetic brand from Pierre Fabre, built around the thermal spring water of Avène and known for care made for sensitive skin.",
  "la-roche-posay": "La Roche-Posay is a French dermatological skincare brand, made with La Roche-Posay thermal spring water and known for its sunscreens (Anthelios), Effaclar for oily skin and Cicaplast.",
  "cerave": "CeraVe is an American skincare brand developed with dermatologists. Its cleansers and moisturisers are made with three essential ceramides.",
  "bioderma": "Bioderma is a French dermatological skincare brand (NAOS), best known for its Sensibio micellar water and ranges for each skin type.",
  "vichy": "Vichy is a French skincare brand made with mineral-rich Vichy volcanic water, known for Minéral 89 and its anti-ageing ranges.",
  "uriage": "Uriage is a French dermo-cosmetic brand made with Uriage thermal water from the French Alps, with ranges for sensitive, dry and oily skin.",
  "svr": "SVR is a French dermatological laboratory known for its skincare ranges for oily and blemish-prone skin (Sebiaclear) and for dry and sensitive skin.",
  "ducray": "Ducray is a French dermatological brand from Pierre Fabre, known for its hair and scalp care (Anaphase+) and skincare for blemish-prone skin.",
  "a-derma": "A-Derma is a French dermatological brand from Pierre Fabre, made with Rhealba oat and known for care for very dry and atopic-prone skin.",
  "klorane": "Klorane is a French botanical brand from Pierre Fabre, known for its plant-based hair care such as its oat dry shampoo, and its baby range.",
  "rene-furterer": "René Furterer is a French hair care brand from Pierre Fabre, known for scalp and hair rituals made with essential oils and plant extracts.",
  "eucerin": "Eucerin is a German dermatological skincare brand from Beiersdorf, known for Hyaluron-Filler, its urea body care and ranges for very dry skin.",
  "nivea": "Nivea is a German skin and body care brand from Beiersdorf, best known for its classic Nivea Creme.",
  "sebamed": "Sebamed is a German skincare brand known for its pH 5.5 formulas for face, body, hair and baby care.",
  "filorga": "Filorga is a French anti-ageing skincare brand inspired by aesthetic medicine.",
  "nuxe": "Nuxe is a French beauty brand known for its Huile Prodigieuse dry oil and plant-based skincare.",
  "the-ordinary": "The Ordinary is a Canadian skincare brand from DECIEM, known for simple formulas with clearly named active ingredients at accessible prices.",
  "mustela": "Mustela is a French brand of skincare for babies, children and mothers-to-be.",
  "isdin": "ISDIN is a Spanish dermatological brand, best known for its sun protection (Fusion Water) and Eryfotona.",
  "sesderma": "Sesderma is a Spanish dermo-cosmetic brand from Valencia, known for its liposome-based serums and creams.",
  "martiderm": "Martiderm is a Spanish skincare brand from Barcelona, known for its skincare ampoules.",
  "noreva": "Noreva is a French dermatological laboratory with skincare ranges for sensitive, dry and blemish-prone skin.",
  "lierac": "Lierac is a French skincare brand known for its anti-ageing face and body care.",
  "phyto": "Phyto is a French hair care brand known for its botanical hair and scalp care.",
  "jonzac": "Jonzac is a French skincare brand made with Jonzac thermal spring water, with organic-certified ranges for sensitive skin.",
  "apivita": "Apivita is a Greek natural beauty brand known for skincare and hair care made with bee products and plant extracts.",
  "frezyderm": "Frezyderm is a Greek dermo-cosmetic brand with skincare, hair care and baby ranges.",
  "garnier": "Garnier is a French skincare and hair care brand from L'Oréal, known for its micellar water and Fructis hair care.",
  "loreal-paris": "L'Oréal Paris is the French beauty brand of the L'Oréal group, with skincare, make-up and hair colour.",
  "kerastase": "Kérastase is a French professional hair care brand from L'Oréal, sold in hair salons worldwide.",
  "essie": "Essie is an American nail polish brand from L'Oréal, known for its wide range of nail colours.",
  "rimmel-london": "Rimmel London is a British make-up brand known for affordable, trend-led make-up.",
  "bourjois-paris": "Bourjois is a French make-up brand founded in Paris.",
  "essence": "Essence is a German make-up brand (cosnova) known for affordable, trend-led cosmetics.",
  "collistar": "Collistar is an Italian beauty brand with skincare, body care, sun care and make-up.",
  "beesline": "Beesline is a Lebanese natural beauty brand known for skincare made with beeswax, honey and plant extracts.",
  "tommee-tippee": "Tommee Tippee is a British baby brand known for its baby bottles, feeding accessories and soothers.",
  "philips-avent": "Philips Avent is a baby care brand known for its baby bottles, breast pumps and feeding accessories.",
  "gum": "GUM is an oral care brand (Sunstar) known for its toothbrushes, interdental brushes and dental floss.",
  "neutrogena": "Neutrogena is an American skincare brand known for its Hydro Boost range and its Norwegian Formula hand cream.",
  "skinceuticals": "SkinCeuticals is an American skincare brand from L'Oréal, known for its antioxidant serums such as C E Ferulic.",
  "roge-cavailles": "Rogé Cavaillès is a French brand of body and intimate hygiene care.",
  "puressentiel": "Puressentiel is a brand known for products made with essential oils.",
  "novexpert": "Novexpert is a French skincare brand known for formulas built on natural active ingredients such as vitamin C and hyaluronic acid.",
  "acm": "ACM is a French dermatological laboratory with skincare for pigmentation-prone, sensitive and blemish-prone skin.",
  "nuk": "NUK is a German baby brand known for its soothers, baby bottles and feeding accessories.",
  "chicco": "Chicco is an Italian baby brand with feeding, care and travel products for babies and young children.",
  "bepanthen": "Bepanthen is a skin care brand from Bayer, known for its nappy care ointment and skin repair creams.",
  "cetaphil": "Cetaphil is a skincare brand known for gentle cleansers and moisturisers for sensitive skin.",
  "embryolisse": "Embryolisse is a French skincare brand best known for its Lait-Crème Concentré.",
  "caudalie": "Caudalie is a French skincare brand known for skincare made with grape extracts.",
  "olaplex": "Olaplex is an American hair care brand known for its bond-building treatments.",
  "maybelline-new-york": "Maybelline New York is an American make-up brand from L'Oréal.",
};

const COUNTRY: Record<string, string> = { French: "France", American: "the United States", German: "Germany", Spanish: "Spain", Italian: "Italy", Greek: "Greece", British: "the United Kingdom", Lebanese: "Lebanon", Canadian: "Canada", Korean: "South Korea", Swiss: "Switzerland", Japanese: "Japan", Polish: "Poland", Swedish: "Sweden", Danish: "Denmark", Belgian: "Belgium", Australian: "Australia", Turkish: "Turkey", Dutch: "the Netherlands", Irish: "Ireland", Portuguese: "Portugal", Hungarian: "Hungary", Austrian: "Austria" };

/** The brand's country of origin, read from its BRAND_INFO line ("… is a French …"); "" when unknown. */
export function brandCountry(slug: string) {
  const m = (BRAND_INFO[slug] ?? "").match(/\bis an? ([A-Z][a-z]+)\b/);
  return (m && COUNTRY[m[1]]) || "";
}
