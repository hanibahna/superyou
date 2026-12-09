// Other shops appear in the iPhone app as 3-letter codes, not their names (App Store rules on other brands' names).
// Fixed codes for the shops we compare with; any new shop gets one made from its name. The website keeps the names.
const FIXED: Record<string, string> = {
  "feel22": "FEL", "skin society": "SKS", "nexuscare": "NXC", "izzat daouk": "IZD", "loolia closet": "LLC", "beauty concept": "BCP",
  "c&f": "CNF", "drugstore online": "DSO", "h by tala": "HBT", "by sara": "BYS", "filiforme": "FLF", "sohati care": "SHC",
  "kencosmetics": "KNC", "buy it online": "BIO", "glow55": "GLW", "360 cosmedics": "TSC", "loréka care": "LRK", "loreka care": "LRK",
  "neovitale": "NVT", "holdal": "HLD",
};

export function shopCode(name: string | null | undefined): string {
  const n = (name ?? "").trim();
  if (!n || /^another shop$/i.test(n)) return "Another shop";
  if (/^[A-Z0-9]{3}$/.test(n)) return n; // already a code
  const k = n.toLowerCase();
  if (FIXED[k]) return FIXED[k];
  const words = n.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const code = words.length >= 3 ? words.slice(0, 3).map((w) => w[0]).join("") : words.length === 2 ? words[0].slice(0, 2) + words[1][0] : (words[0] ?? "SHP").replace(/[aeiou]/gi, "").padEnd(3, "X").slice(0, 3);
  return code.toUpperCase().padEnd(3, "X").slice(0, 3);
}

/** Swap other shops' names for codes on a product sent to the app (shops list, matched shop, compared shop). */
export function codeShops<T>(p: T): T {
  const x = p as Record<string, unknown>;
  if (!x || typeof x !== "object") return p;
  const out: Record<string, unknown> = { ...x };
  if (Array.isArray(x.shops)) out.shops = (x.shops as unknown[]).map((s) => (Array.isArray(s) ? [s[0] ? shopCode(String(s[0])) : s[0], ...s.slice(1)] : s));
  if (typeof x.match === "string") out.match = shopCode(x.match);
  if (typeof x.cmpShop === "string") out.cmpShop = shopCode(x.cmpShop);
  delete out.photosFrom; // internal: where the photos came from
  return out as T;
}
