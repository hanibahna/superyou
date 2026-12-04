// Campaign words that must not show when that campaign is off (owner's rule, 4 Dec 2026): Black Friday and
// friends outside Black Friday, Christmas outside Christmas mode, the advent calendar outside 1–24 December.
// Applied to admin-written text (menus, footer, announcement, homepage sections), so old copy disappears by
// itself and comes back when the campaign runs again. Client-safe.

export type PromoCtx = { bf: boolean; xmas: boolean; advent: boolean };

const CAMPAIGNS: [RegExp, keyof PromoCtx][] = [
  [/black\s*friday|black\s*november|black\s*week|cyber\s*monday|white\s*friday|الجمعة السوداء|vendredi\s*noir/i, "bf"],
  [/christmas|xmas|x-mas|no[eë]l\b|santa|ميلاد/i, "xmas"],
  [/advent/i, "advent"],
];
const HREFS: [RegExp, keyof PromoCtx][] = [
  [/[?&]bf=1|black-?friday|cyber-?monday/i, "bf"],
  [/^\/christmas(\/|$|\?)|christmas|xmas/i, "xmas"],
  [/^\/advent(\/|$|\?)/i, "advent"],
];

/** Does this text name a campaign that is off right now? */
export function staleText(text: string | undefined | null, ctx: PromoCtx) {
  return !!text && CAMPAIGNS.some(([re, k]) => !ctx[k] && re.test(text));
}
export function staleHref(href: string | undefined | null, ctx: PromoCtx) {
  return !!href && HREFS.some(([re, k]) => !ctx[k] && re.test(href));
}

/** Text with the stale parts taken out: a list item ("…your code, early Black Friday access and tips") or the
 *  whole sentence when it is about the campaign. */
export function cleanText(text: string, ctx: PromoCtx, also: RegExp[] = []): string {
  const bad = (s: string) => staleText(s, ctx) || also.some((re) => re.test(s));
  if (!text || !bad(text)) return text;
  const sentences = text.split(/(?<=[.!?])\s+|\n+/);
  const out: string[] = [];
  for (const s of sentences) {
    if (!bad(s)) { out.push(s); continue; }
    const end = /[.!?]$/.test(s) ? s.slice(-1) : "";
    const body = end ? s.slice(0, -1) : s;
    const tok = body.split(/(\s*,\s*|\s+and\s+|\s+&\s+|\s*·\s*|\s*\|\s*)/);
    const items: [string, string][] = []; // [delimiter before, item]
    for (let i = 0; i < tok.length; i += 2) items.push([i ? tok[i - 1] : "", tok[i]]);
    const kept = items.filter(([, p]) => p.trim() && !bad(p));
    if (!kept.length || kept.length === items.length || kept[0] !== items[0]) continue; // the sentence is about the campaign
    const andDelim = items.find(([d, p]) => bad(p) && /and|&/.test(d))?.[0];
    if (andDelim && kept.length > 1 && /,/.test(kept[kept.length - 1][0])) kept[kept.length - 1] = [andDelim, kept[kept.length - 1][1]];
    out.push(kept.map(([d, p], i) => (i ? d : "") + p).join("") + end);
  }
  return out.join(" ").trim();
}

type Linkish = { label?: string; title?: string; href: string; children?: Linkish[] };
/** Links to campaigns that are off, or named after them, are dropped; duplicates in one list too. */
export function cleanLinks<T extends Linkish>(links: T[], ctx: PromoCtx): T[] {
  const seen = new Set<string>();
  return links.flatMap((l) => {
    if (staleHref(l.href, ctx) || staleText(l.label ?? l.title, ctx)) return [];
    const k = `${l.href}|${(l.label ?? l.title ?? "").toLowerCase()}`;
    if (l.href !== "#" && seen.has(l.href)) return [];
    seen.add(l.href); seen.add(k);
    return [l.children ? { ...l, children: cleanLinks(l.children, ctx) } : l];
  });
}

/** Homepage / panel sections: hide a section whose headline is about an off campaign, drop off-campaign
 *  cards inside it, and clean the rest of its text. */
export function cleanSection<T>(s: T, ctx: PromoCtx): T | null {
  if (!s || typeof s !== "object") return s;
  const o = s as Record<string, unknown>;
  for (const k of ["eyebrow", "title", "badge", "headline", "label"]) if (typeof o[k] === "string" && staleText(o[k] as string, ctx)) return null;
  for (const k of ["href", "link"]) if (typeof o[k] === "string" && staleHref(o[k] as string, ctx)) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (Array.isArray(v)) out[k] = v.map((x) => (x && typeof x === "object" ? cleanSection(x, ctx) : x)).filter((x) => x !== null);
    else if (typeof v === "string" && /^(text|intro|description|sub|subtitle|cta|cta2)$/.test(k)) out[k] = cleanText(v, ctx);
    else out[k] = v;
  }
  return out as T;
}
