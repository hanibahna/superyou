// Extra filters on the Sports Nutrition pages (Type, Flavour, Form, Diet), read from the product's name,
// variant and size. A product can match several options (e.g. a chocolate whey in sachets).

type Opt = { slug: string; label: string; re: RegExp; not?: RegExp };
export type SportGroup = { key: "stype" | "flavour" | "form" | "diet"; title: string; opts: Opt[] };

const BAR = /\bbars?\b|cookie|wafer|waffer|chips|dessert|crush\b/i;

export const SPORT_FACETS: SportGroup[] = [
  { key: "stype", title: "Type", opts: [
    { slug: "whey", label: "Whey protein", re: /whey|nitro-?tech/i, not: BAR },
    { slug: "isolate", label: "Whey isolate", re: /isolate|iso ?whey|metapure/i, not: /beef/i },
    { slug: "vegan", label: "Vegan protein", re: /vegan protein|plant[- ]based protein|veggie protein/i },
    { slug: "casein", label: "Casein", re: /casein/i },
    { slug: "beef", label: "Beef protein", re: /beef protein/i },
    { slug: "gainer", label: "Mass gainer", re: /gainer|mega mass|serious mass/i },
    { slug: "bars", label: "Protein bars & snacks", re: BAR },
    { slug: "drinks", label: "Protein drinks", re: /protein shake|milk protein|\brtd\b|liquid/i },
    { slug: "creatine", label: "Creatine", re: /creatin/i, not: /protein powder with creatine/i },
    { slug: "amino", label: "BCAA & EAA", re: /bcaa|bcca|\beaa\b|amino/i },
    { slug: "glutamine", label: "Glutamine", re: /glutamine/i },
    { slug: "carnitine", label: "L-Carnitine", re: /carnitine/i },
    { slug: "preworkout", label: "Pre-workout", re: /pre[- ]?workout|\bpump\b|total rush|\brage\b|citrulline|beta[- ]?alanine|aakg|arginine|nitr(ox|ic)/i },
    { slug: "electrolytes", label: "Electrolytes", re: /electrolyte|isotonic/i },
    { slug: "gels", label: "Energy gels", re: /energy gel/i },
    { slug: "shakers", label: "Shakers", re: /shaker/i },
  ] },
  { key: "flavour", title: "Flavour", opts: [
    { slug: "chocolate", label: "Chocolate", re: /choc|brownie|cocoa|cacao|nougat|fudge/i },
    { slug: "vanilla", label: "Vanilla", re: /vanill/i },
    { slug: "strawberry", label: "Strawberry", re: /strawberr/i },
    { slug: "cookies", label: "Cookies & cream", re: /cookies? ?(&|and|n) ?cream/i },
    { slug: "coffee", label: "Coffee", re: /coffee|caff[eé] latte|latte|mocha|cappuccino/i, not: /caffeine/i },
    { slug: "caramel", label: "Caramel & toffee", re: /caramel|toffee|cr[eè]me br[uû]l[eé]e/i },
    { slug: "peanut", label: "Peanut butter", re: /peanut/i },
    { slug: "banana", label: "Banana", re: /banana/i },
    { slug: "fruit", label: "Fruity", re: /fruit|berr(y|ies)|raspberr|mango|peach|lemon|lime|orange|watermelon|apple|grape|cherry|pineapple|kiwi|tropical|lychee|passion|razz|cranberr|pinacolada|pina colada|blackcurrant/i, not: /grapefruit seed/i },
    { slug: "cola", label: "Cola & energy", re: /cola|energy burst|ice ?(blast|burst)/i },
    { slug: "unflavoured", label: "Unflavoured", re: /unflavou?red|natural flavou?r|neutral/i },
  ] },
  { key: "form", title: "Form", opts: [
    { slug: "powder", label: "Powder (tub or bag)", re: /powder|\b\d+(\.\d+)?\s?(g|gr|grams?|kg|lb|lbs)\b|\btub\b/i, not: /\b(1[0-9]|[2-9][0-9])\s?g(r)?\b.*\bbar\b|\bbars?\b|cookie|wafer|chips|capsule|caps\b|tablet|sachet|\brtd\b|liquid|drink|gel\b|shaker/i },
    { slug: "caps", label: "Capsules & tablets", re: /caps|capsule|tablet|\btabs?\b|softgel|\b\d+\s?mg\b/i, not: /powder/i },
    { slug: "bar", label: "Bars & snacks", re: BAR },
    { slug: "drink", label: "Drinks (ready to drink)", re: /\brtd\b|drink|liquid|protein shake|milk protein|vitamin water/i, not: /powder|drink powder/i },
    { slug: "sachet", label: "Sachets & single servings", re: /sachet|single|stick|\b2[05] ?g(r)?\b|effervescent/i },
    { slug: "gel", label: "Gels", re: /\bgel\b/i },
  ] },
  { key: "diet", title: "Diet", opts: [
    { slug: "vegan", label: "Vegan / plant-based", re: /vegan|plant[- ]based|veg caps/i },
    { slug: "zero", label: "Zero / sugar-free", re: /\bzero\b|sugar[- ]free|no added sugar|no sugar/i },
    { slug: "lowcarb", label: "Low carb / keto", re: /low carb|keto/i },
    { slug: "highprotein", label: "High protein snack", re: /high protein|protein (bar|cookie|wafer|chips)/i },
    { slug: "caffeinefree", label: "Caffeine-free", re: /caffeine[- ]free|stim[- ]free|non[- ]stim/i },
    { slug: "lactose", label: "Lactose-free / isolate", re: /lactose[- ]free|isolate|clear/i },
  ] },
];

const text = (p: { name: string; variant?: string; size?: string }) => `${p.name} ${p.variant ?? ""} ${p.size ?? ""}`;

export function sportMatch(key: SportGroup["key"], slug: string, p: { name: string; variant?: string; size?: string }): boolean {
  const o = SPORT_FACETS.find((g) => g.key === key)?.opts.find((x) => x.slug === slug);
  if (!o) return false;
  const s = text(p);
  return o.re.test(s) && !(o.not && o.not.test(s));
}

export const isSportsCollection = (key?: string) => !!key && key.toLowerCase().startsWith("sports-nutrition");
