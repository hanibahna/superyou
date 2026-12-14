// Christmas mode (Admin → Christmas mode). One switch dresses the whole shop for the season:
// warm snow that drifts with the mouse / scroll, fairy lights under the header, a Santa hat on the logo,
// festive colours, a Christmas strip, a gift hunt game, a Christmas spin wheel and advent doors.
// Client-safe: no server code here.

import { z } from "zod";

export type Xmas = {
  enabled: boolean;
  /** Last day of the theme (YYYY-MM-DD, Beirut). After it, the shop goes back to normal by itself. */
  endsAt: string;
  snow: { enabled: boolean; amount: "light" | "medium" | "heavy"; interactive: boolean; glow: boolean };
  /** Santa hat on the logo, warm fairy lights under the header, snow caps on Add to bag buttons. */
  decor: boolean;
  /** Add to bag buttons while the theme runs: a Christmas colour with snow inside the top, or left as they are. */
  buttons: "cranberry" | "pine" | "dark" | "plain";
  /** Cranberry & ivory colours while the theme runs (the saved theme comes back after). */
  colours: boolean;
  strip: { enabled: boolean; text: string };
  /** Find the hidden gifts on 5 pages → a one-off Christmas code. */
  /** reward: "samples" = one free sample per product bought (nothing off the price); "percent" = up to percent % extra off. */
  hunt: { enabled: boolean; reward: "samples" | "percent"; percent: number; minSubtotal: number; validDays: number };
  /** Spin-to-win pop-up in Christmas colours. */
  wheel: boolean;
  /** Snowflakes and gold sparkles from the button when something goes in the bag. */
  cartBurst: boolean;
  /** Sleigh bells on add to bag, chimes in the gift hunt, Jingle Bells on the strip's bell (only after a tap; shoppers can mute). */
  sound: boolean;
  /** Gentle instrumental carols in the background. auto: start on the shopper's first tap/click (browsers don't
   *  allow sound before that), button: only when they press ♪, off: no music. Shoppers can always turn it off. */
  music: "auto" | "button" | "off";
  /** Live countdown to Christmas in the strip, on the homepage and on /christmas/. */
  countdown: boolean;
  /** Advent calendar doors left empty in Growth → Advent show a real offer from the shop that day. */
  adventAuto: boolean;
  /** 1–24 Dec: the homepage main banner becomes the advent calendar (doors, today glowing); the usual hero comes back on the 25th. */
  heroAdvent: boolean;
  /** How the doors sit on that banner: a Christmas tree (star on top) or a grid like /advent/. */
  adventLayout: "tree" | "grid";
  adventTitle: string;
  /** "Make it dance" on the homepage: a pop-up and a button; every tap is a new dance and a new jingle,
   *  and the shopper can send it as a Christmas card link (WhatsApp / email) with the card's promo code. */
  dance: { enabled: boolean; popup: boolean };
  /** Daily bell contest in the show: a WhatsApp-verified name, the carol of the day, 3 tries, top score wins an ornament. */
  contest?: { enabled: boolean; reminder?: boolean };
  /** Products hung on the show's tree as ornaments (product slugs, up to 15). Empty = the products on the page being viewed. */
  ornaments?: string[];
  /** Promo code printed on the Christmas cards people send (works in the cart while Christmas mode runs). */
  /** reward: "samples" = one free Christmas sample per product bought (nothing off the price); "percent" = up to percent % extra off. */
  card: { enabled: boolean; code: string; reward: "samples" | "percent"; percent: number; minSubtotal: number };
  /** /christmas/ page. */
  page: { title: string; intro: string; collection: string };
};

export const defaultXmas: Xmas = {
  enabled: true,
  endsAt: "2027-01-07",
  snow: { enabled: true, amount: "medium", interactive: true, glow: true },
  decor: true,
  buttons: "cranberry",
  colours: true,
  strip: { enabled: true, text: "Merry Christmas from SuperYou" },
  hunt: { enabled: true, reward: "samples", percent: 10, minSubtotal: 30, validDays: 14 },
  wheel: true,
  cartBurst: true,
  sound: true,
  music: "auto",
  countdown: true,
  adventAuto: true,
  heroAdvent: true,
  adventLayout: "tree",
  adventTitle: "Unwrap the super in you, one door a day",
  dance: { enabled: true, popup: true },
  card: { enabled: true, code: "MERRYXMAS", reward: "samples", percent: 10, minSubtotal: 30 },
  page: { title: "Christmas at SuperYou", intro: "Gifts for everyone on your list, a door to open every day until the 24th, and five little gifts hidden around the shop.", collection: "" },
};

export const xmasSchema = z.object({
  enabled: z.boolean(),
  endsAt: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Use a date like 2027-01-07"),
  snow: z.object({ enabled: z.boolean(), amount: z.enum(["light", "medium", "heavy"]), interactive: z.boolean(), glow: z.boolean() }),
  decor: z.boolean(),
  buttons: z.enum(["cranberry", "pine", "dark", "plain"]),
  colours: z.boolean(),
  strip: z.object({ enabled: z.boolean(), text: z.string().max(120) }),
  hunt: z.object({ enabled: z.boolean(), reward: z.enum(["samples", "percent"]).default("samples"), percent: z.number().min(1).max(50), minSubtotal: z.number().min(0).max(1000), validDays: z.number().int().min(1).max(60) }),
  wheel: z.boolean(),
  cartBurst: z.boolean(),
  sound: z.boolean(),
  music: z.enum(["auto", "button", "off"]),
  countdown: z.boolean(),
  adventAuto: z.boolean(),
  heroAdvent: z.boolean(),
  adventLayout: z.enum(["tree", "grid"]),
  adventTitle: z.string().max(90),
  dance: z.object({ enabled: z.boolean(), popup: z.boolean() }),
  contest: z.object({ enabled: z.boolean(), reminder: z.boolean().optional() }).optional(),
  ornaments: z.array(z.string().max(160)).max(15).optional(),
  card: z.object({ enabled: z.boolean(), code: z.string().regex(/^[A-Za-z0-9-]{3,24}$/, "Letters, numbers and dashes"), reward: z.enum(["samples", "percent"]).default("samples"), percent: z.number().min(1).max(50), minSubtotal: z.number().min(0).max(1000) }),
  page: z.object({ title: z.string().max(80), intro: z.string().max(400), collection: z.string().max(80) }),
});

export function withXmasDefaults(v: Partial<Xmas> | null): Xmas {
  const d = defaultXmas;
  if (!v) return d;
  return { ...d, ...v, snow: { ...d.snow, ...v.snow }, strip: { ...d.strip, ...v.strip }, hunt: { ...d.hunt, ...v.hunt }, dance: { ...d.dance, ...v.dance }, contest: { enabled: true, ...v.contest }, card: { ...d.card, ...v.card }, page: { ...d.page, ...v.page } };
}

/** Where the gifts hide. One per page type; the gift shows up once the shopper has looked around a little. */
export const HUNT_SPOTS = [
  { id: "home", label: "Home page", href: "/", test: (p: string) => p === "/" },
  { id: "shop", label: "The shop", href: "/shop/", test: (p: string) => /^\/(shop|collections|brands)(\/|$)/.test(p) },
  { id: "product", label: "Any product page", href: "/shop/", test: (p: string) => /^\/products\/[^/]+/.test(p) },
  { id: "scan", label: "SuperScan (3D skin scan)", href: "/skin-scan/", test: (p: string) => /^\/skin-scan(\/|$)/.test(p) },
  { id: "christmas", label: "Our Christmas page", href: "/christmas/", test: (p: string) => /^\/christmas(\/|$)/.test(p) },
] as const;
export type SpotId = (typeof HUNT_SPOTS)[number]["id"];
export const isSpot = (s: string): s is SpotId => HUNT_SPOTS.some((x) => x.id === s);

/** What the browser gets. */
export type XmasPublic = {
  on: boolean;
  snow: Xmas["snow"] | null;
  decor: boolean;
  buttons: Xmas["buttons"];
  colours: boolean;
  strip: string | null;
  hunt: { reward: "samples" | "percent"; percent: number; minSubtotal: number; validDays: number } | null;
  wheel: boolean;
  cartBurst: boolean;
  sound: boolean;
  music: "auto" | "button" | "off";
  countdown: boolean;
  dance: { popup: boolean } | null;
  contest: boolean;
  /** 25 December to the last day: the Christmas button and bubble wish a happy New Year instead. */
  newYear: boolean;
  ornaments: { href: string; src: string; alt: string }[]; // chosen in Admin; empty = use the page's own products
  card: { code: string; reward: "samples" | "percent"; percent: number; minSubtotal: number; endsAt: string } | null;
  advent: boolean; // a door to open today (1–24 Dec)
  adventHero: { day: number; title: string; layout: "tree" | "grid" } | null; // homepage main banner = advent calendar
  daysToXmas: number; // 0 on Christmas day, negative after
};

/** Beirut calendar day, YYYY-MM-DD. */
export const beirutDay = (t = Date.now()) => new Date(t + 2 * 3600e3).toISOString().slice(0, 10);

export function isLive(x: Xmas, now = Date.now()) {
  return x.enabled && (!x.endsAt || beirutDay(now) <= x.endsAt);
}

/** Festive palette (deep cranberry on warm ivory). */
export const xmasTheme = { primary: "#a3202c", ink: "#2a1d1b", sale: "#b3202a", background: "#fffcf7" };

/** What the gift hunt gives, in one phrase for the shop ("a free sample with every product you buy"). */
export function huntOffer(h: { reward?: "samples" | "percent"; percent: number }) {
  return (h.reward ?? "samples") === "samples" ? "a free sample with every product you buy" : `up to ${h.percent}% extra off, on top of our sale prices`;
}
