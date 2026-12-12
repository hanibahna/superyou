// Post studio (Admin → Marketing → Post studio): Instagram / Facebook posts and stories built from any text and
// pictures. The admin fills in slides; the server draws each slide in the SuperYou design direction (fonts,
// colours, frame, logo, sizes fitted to the text) as a JPEG at /api/studio/<id>/<n>.jpg, which Instagram and
// Facebook fetch when publishing. Client-safe: types, defaults and validation only.

import { z } from "zod";

export const FORMATS = { feed: [1080, 1350], story: [1080, 1920], square: [1080, 1080] } as const;
export type Format = keyof typeof FORMATS;
export type Theme = "christmas" | "everyday";
export type Layout = "cover" | "text" | "steps" | "image" | "full";

export type Slide = {
  layout: Layout;
  kicker: string; // small line above the title
  title: string;
  body: string;
  items: string[]; // steps / bullet points
  image: string; // picture URL (uploaded or any https link)
  fit: "contain" | "cover";
  cta: string; // button-style line at the bottom
};

export type Published = { id: string; link?: string; at: string; version: number };
export type Lang = "en" | "ar";
/** How to publish: English only, Arabic only, both as two separate posts, or both in one post (English pages, then Arabic). */
export type PostLang = "en" | "ar" | "both" | "one";
export type StudioPost = {
  id: string;
  name: string;
  format: Format;
  theme: Theme;
  slides: Slide[];
  caption: string;
  /** Arabic version: same pictures, the message rebuilt in Arabic (editable). */
  ar?: { slides: Slide[]; caption: string };
  version: number; // bumps on every save, so pictures refresh
  updatedAt: string;
  published: { ig?: Published; fb?: Published; igStory?: Published[]; fbStory?: Published[]; igAr?: Published; fbAr?: Published; igStoryAr?: Published[]; fbStoryAr?: Published[] };
};

export const blankSlide = (layout: Layout = "cover"): Slide => ({ layout, kicker: "", title: "", body: "", items: [], image: "", fit: "contain", cta: "" });

export const slideSchema = z.object({
  layout: z.enum(["cover", "text", "steps", "image", "full"]),
  kicker: z.string().max(60),
  title: z.string().max(140),
  body: z.string().max(600),
  items: z.array(z.string().max(140)).max(6),
  image: z.string().max(600).refine((v) => !v || /^https:\/\//.test(v), "Pictures must be https links"),
  fit: z.enum(["contain", "cover"]),
  cta: z.string().max(60),
});

export const postInput = z.object({
  id: z.string().regex(/^[a-z0-9]{6,24}$/).optional(),
  name: z.string().min(1).max(80),
  format: z.enum(["feed", "story", "square"]),
  theme: z.enum(["christmas", "everyday"]),
  slides: z.array(slideSchema).min(1).max(10),
  caption: z.string().max(2200),
  ar: z.object({ slides: z.array(slideSchema).min(1).max(10), caption: z.string().max(2200) }).optional(),
});
export type PostInput = z.infer<typeof postInput>;

/** The picture URL for one slide (n starts at 1). Version in the query so a changed post is fetched fresh. */
/** Bumped whenever the drawing itself changes, so published and cached pictures pick up the new design. */
const RENDER = 4;
export const slideUrl = (p: Pick<StudioPost, "id" | "version">, n: number, origin = "https://www.superyoulb.com", lang: Lang = "en") => `${origin}/api/studio/${p.id}/${n}.jpg?v=${p.version}.${RENDER}${lang === "ar" ? "&l=ar" : ""}`;
