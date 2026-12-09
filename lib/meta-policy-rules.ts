// Meta commerce policy filter: which products stay out of the catalog that Facebook, Instagram
// and WhatsApp read (the website is not affected). Each rule can be switched off in
// Admin → Meta catalog exclusions, and single products can be let through or kept out by hand.

const W = (src: string) => new RegExp(`(?<![\\p{L}\\d])(?:${src})(?![\\p{L}\\d])`, "iu");

export type PolicyRule = { key: string; label: string; why: string; cats?: string[]; re?: RegExp; unless?: RegExp; borderline?: boolean };

// Words that show a product is applied to skin or hair, or is an accessory, not taken by mouth.
const NOT_EATEN = W(String.raw`creams?|crème|creme|serums?|sérum|lotions?|cleansers?|shampoos?|shampooing|conditioners?|masks?|masques?|toners?|moisturi[sz]ers?|balms?|baumes?|lip|toothpastes?|dentifrice|mouthwash|eyeliner|mascara|foundation|barrier|ointment|pommade|oils? for (?:skin|hair|body)|scalp|hair|makers?|feeders?|containers?|dispensers?|box|bowls?|spoons?|bottles?|biberons?|descaling|detergent|cleaning|steril[a-z]*|stérilis[a-z]*|blenders?|steamers?|pouches|eye care|powder for (?:body|baby skin)|talc|wipes?|lingettes?|bath|shower`);

export const POLICY_RULES: PolicyRule[] = [
  {
    key: "ingestible",
    label: "Supplements & ingestibles",
    why: "Vitamins, capsules, gummies, powders and drinks taken by mouth. Meta does not allow ingestible supplements in shops.",
    cats: ["supplements", "health", "nutrition", "vitamins", "medical", "pharmacy", "parapharmacy"],
    unless: NOT_EATEN,
    re: W(String.raw`food supplements?|dietary supplements?|complément alimentaire|compléments alimentaires|gummies|gummy|gumee|softgels?|capsules?|caps|gélules?|gelules?|tablets?|comprimés?|effervescent|sachets?|drinkable|buvables?|protein powder|whey|collagen (?:powder|drink|shot|sachet)s?|omega[- ]?3|probiotics?|fish oil|syrup|sirop|herbal tea|tisane|detox tea|cod liver oil|iron drops|vitamin d drops`),
  },
  {
    key: "infant-nutrition",
    label: "Infant formula & baby food",
    why: "Infant formula, milk powders, cereals and baby food. Meta lists infant and adult nutrition formula as not allowed.",
    unless: NOT_EATEN,
    re: W(String.raw`infant formula|formula milk|milk powder|growing[- ]up milk|follow[- ]on milk|lait (?:infantile|de croissance|en poudre)|baby (?:cereals?|food|purée|puree)|aptamil|similac|enfamil|bebelac|guigoz|nan (?:optipro|supreme|ha)|novalac|nutrilon|cerelac|hipp (?:combiotic|organic)|blédina|bledina`),
  },
  {
    key: "medical",
    label: "Medicines & medical devices",
    why: "Medicines, treatments for medical conditions, tests and medical devices. Meta does not allow medical and healthcare products in shops.",
    unless: W(String.raw`bath thermometer|room thermometer|hygrometer|toothpaste`),
    re: W(String.raw`pic solution|digital monitor|stetho[a-z]*|cardio[a-z]* .{0,20}monitor|earloop masks?|surgical masks?|medical masks?|ffp2|kn95|n95|medical device|dispositif médical|thermometers?|blood pressure|tensiomètre|glucometers?|glucose|nebuli[sz]ers?|inhalers?|hearing aids?|contact lens(?:es)?|lentilles|pregnancy tests?|ovulation tests?|test de grossesse|syringes?|seringues?|catheters?|plasters?|pansements?|wound|plaies?|compression (?:stockings?|socks)|bas de contention|orthopedic|orthopédique|brace|nasal spray|spray nasal|eye drops|collyre|ear drops|minoxidil|hydroquinone|anti[- ]?lice|anti[- ]?poux|lice|poux|antifungal|anti[- ]?fongique|hemorrhoids?|hémorroïdes|haemorrhoids?|wart|verrues?|cold sores?|herpes|nicotine|cough|toux|sore throat|maux de gorge|decongestant|antiseptic|antiseptique|disinfectant|désinfectant|pharmaceutical|medicated|médicamenteux`),
  },
  {
    key: "adult",
    label: "Adult & sexual wellness",
    why: "Condoms, lubricants, intimate stimulation and sexual enhancement products. Meta does not allow adult products in shops.",
    re: W(String.raw`condoms?|préservatifs?|lubricants?|lubrifiants?|lube|durex|manix|sex toys?|vibrators?|massage gel 2 in 1|delay spray|retardant|stimulating gel|gel stimulant|aphrodisiac|libido|erection|érection|intimate pleasure`),
  },
  {
    key: "weight",
    label: "Weight loss & body-shape claims",
    why: "Fat burners, appetite control and weight-loss products. Meta treats these as health products and often flags them.",
    re: W(String.raw`weight loss|lose weight|perte de poids|fat burn(?:er|ing)?|brûle[- ]graisses?|appetite|coupe[- ]faim|slimming (?:capsules?|tea|drink|tablets?)|minceur (?:gélules?|thé)|detox tea`),
  },
  {
    key: "baby-devices",
    label: "Breast pumps, nebulisers & nasal aspirators",
    why: "Health devices for mother and baby. Meta rejected all of these as medical devices on 28 Nov 2026; switch this off only if Meta approves them for you after a review.",
    re: W(String.raw`breast pumps?|(?:wearable|electric|manual) (?:electric )?pumps?|tire[- ]lait|nasal aspirators?|mouche[- ]bébé|nebuli[sz]ers?|teething gel`),
  },
  {
    key: "animals",
    label: "Pet & animal products",
    why: "Pet shampoos, flea and tick care and other animal products. WhatsApp's commerce policy does not allow products for animals in catalogs.",
    unless: W(String.raw`cat[- ]?eyes?|cat[- ]?walk|horse chestnut|horsetail|marron d'inde|prêle`),
    re: W(String.raw`pets?|dogs?|puppy|puppies|cats?|kittens?|chiens?|chats?|flea|fleas|ticks?|puces|tiques|veterinary|vétérinaire|animal care|horse`),
  },
  {
    key: "otc-medicine",
    label: "Pain relief & over-the-counter medicines",
    why: "Painkillers, fever and cold medicines, antiseptics and medicated treatments. Meta and WhatsApp do not allow drugs, prescription or not, in catalogs.",
    re: W(String.raw`paracetamol|acetaminophen|ibuprofen|aspirin|analgesics?|painkillers?|pain relief|anti[- ]inflammatory|antibiotic|antifungal|antihistamine|decongestant|cough syrup|sirop|throat lozenges?|medicated|médicament|drug`),
  },
  {
    key: "cannabis",
    label: "CBD, cannabis & tobacco",
    why: "CBD, cannabis and nicotine products. Meta does not allow them in shops.",
    re: W(String.raw`cbd|cannabidiol|cannabis|thc|marijuana|e[- ]?cig(?:arette)?s?|vape|vapes|e[- ]?liquids?`),
  },
];

export type MetaPolicy = { off: string[]; allow: string[]; block: string[] };
export const DEFAULT_POLICY: MetaPolicy = { off: [], allow: [], block: [] };

export type Exclusion = { rule: string; match: string };

/** Why a product stays out of the Meta catalog, or null when it can go in. */
export function metaExclusion(p: { id: string; slug: string; brand: string; name: string; category: string; feedCategory?: string }, policy: MetaPolicy): Exclusion | null {
  if (policy.allow.includes(p.slug)) return null;
  if (policy.block.includes(p.slug)) return { rule: "manual", match: "kept out by hand" };
  const text = `${p.brand} ${p.name}`;
  for (const r of POLICY_RULES) {
    if (policy.off.includes(r.key)) continue;
    // The shop category only: feedCategory is where a product came from before it was re-sorted
    // (a vitamin C cream moved out of Supplements keeps feedCategory "supplements").
    const cat = r.cats?.includes(p.category) ? p.category : undefined;
    if (cat) return { rule: r.key, match: `category: ${cat}` };
    if (r.unless?.test(text)) continue;
    const m = r.re?.exec(text);
    if (m) return { rule: r.key, match: m[0] };
  }
  return null;
}

export const ruleLabel = (key: string) => (key === "manual" ? "Kept out by hand" : POLICY_RULES.find((r) => r.key === key)?.label ?? key);
