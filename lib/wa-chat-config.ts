// Website WhatsApp chat (Admin → WhatsApp → Website chat). Client-safe: types, defaults, validation.
//  • button: the plain green WhatsApp button (desktop corner).
//  • popup:  the button opens a small chat-style card with quick choices; each opens WhatsApp with the text typed.
//  • live:   shoppers chat on the site; messages go to the team's WhatsApp and their replies come back to the site.

import { z } from "zod";

export type ChatMode = "button" | "popup" | "live";
export type ChatChoice = { label: string; text: string };

export type ChatConfig = {
  mode: ChatMode;
  number: string; // shop WhatsApp number shoppers write to (digits, international)
  title: string;
  greeting: string;
  hours: string;
  choices: ChatChoice[];
  team: string[]; // live chat: team WhatsApp numbers that receive website messages (server only)
  template: string; // live chat: approved template used when a team number hasn't written in 24 h (server only)
  templateLang: string;
  replyTemplate: string; // live chat: approved template that carries a team reply to the shopper's WhatsApp after they leave the page
  /** Live chat: an instant reply to a new website message, signed with a rep name (taken in turn from reps). */
  autoReply: boolean;
  autoText: string; // within opening hours; {customer} = shopper's first name, {rep} = rep name
  autoAfterText: string; // outside opening hours
  reps: string[];
  openDays: number[]; // 0 = Sunday … 6 = Saturday (Beirut time)
  openFrom: string; // "09:00"
  openTo: string; // "20:00"
};

export const defaultChatConfig: ChatConfig = {
  mode: "popup",
  number: "96176628656",
  title: "SuperYou",
  greeting: "Hi! How can we help?",
  hours: "We usually reply within minutes, Mon–Sat 9:00–20:00",
  choices: [
    { label: "Product advice", text: "Hi, I'd like advice choosing a product." },
    { label: "My order", text: "Hi, I have a question about my order." },
    { label: "Offers", text: "START" },
  ],
  team: [],
  template: "",
  templateLang: "en",
  replyTemplate: "website_chat_reply",
  autoReply: true,
  autoText: "Hi {customer}! Thanks for contacting SuperYou 💚 {rep} from our team will be with you in a moment.",
  autoAfterText: "Hi {customer}! Thanks for your message 💚 Our team is offline right now. {rep} will get back to you as soon as we open, here or on your WhatsApp.",
  reps: ["Rita", "Karim", "Maya", "Elie", "Nour", "Rami", "Christelle", "Tony", "Lea", "Joe"],
  openDays: [1, 2, 3, 4, 5, 6],
  openFrom: "09:00",
  openTo: "20:00",
};

export const chatConfigSchema = z.object({
  mode: z.enum(["button", "popup", "live"]),
  number: z.string().regex(/^\d{8,15}$/, "WhatsApp number: digits only, with country code, e.g. 96176628656"),
  title: z.string().trim().min(1).max(40),
  greeting: z.string().trim().min(1).max(200),
  hours: z.string().trim().max(120),
  choices: z.array(z.object({ label: z.string().trim().min(1).max(30), text: z.string().trim().min(1).max(300) })).max(6),
  team: z.array(z.string().regex(/^\d{8,15}$/, "Team numbers: digits only, with country code")).max(5),
  template: z.string().trim().max(512).regex(/^[a-z0-9_]*$/, "Template name: lowercase letters, numbers and _"),
  templateLang: z.string().trim().min(2).max(10),
  replyTemplate: z.string().trim().max(512).regex(/^[a-z0-9_]*$/, "Template name: lowercase letters, numbers and _").default("website_chat_reply"),
  autoReply: z.boolean().default(defaultChatConfig.autoReply),
  autoText: z.string().trim().max(400).default(defaultChatConfig.autoText),
  autoAfterText: z.string().trim().max(400).default(defaultChatConfig.autoAfterText),
  reps: z.array(z.string().trim().min(1).max(30)).max(30).default(defaultChatConfig.reps),
  openDays: z.array(z.number().int().min(0).max(6)).max(7).default(defaultChatConfig.openDays),
  openFrom: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Opening time: HH:MM").default(defaultChatConfig.openFrom),
  openTo: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Closing time: HH:MM").default(defaultChatConfig.openTo),
});

/** What the browser gets (no team numbers, no template). */
export type PublicChat = Pick<ChatConfig, "mode" | "number" | "title" | "greeting" | "hours" | "choices">;
export const publicChat = (c: ChatConfig, liveReady: boolean): PublicChat => ({
  mode: c.mode === "live" && !liveReady ? "popup" : c.mode,
  number: c.number, title: c.title, greeting: c.greeting, hours: c.hours, choices: c.choices,
});

export type ChatMsg = { from: "you" | "team"; text: string; at: string; via?: "whatsapp" /* sent or received on WhatsApp, not on the site */; by?: string /* team: the rep name shown on the reply */; media?: ChatMedia /* a photo, sticker, voice note, video or file sent by the team from WhatsApp */; auto?: boolean /* the instant auto-reply */; st?: "sent" | "delivered" | "read" | "queued" /* shopper messages: how far it got to the team (WhatsApp ticks) */ };
export type ChatMedia = { kind: "image" | "sticker" | "audio" | "video" | "document"; id: string; mime?: string; name?: string };
export type ChatMeta = {
  sid: string;
  code: string; // short code the team can type, e.g. K7Q2
  name: string;
  phone: string;
  page: string;
  startedAt: string;
  lastAt: string;
  lastFrom: "you" | "team";
  lastText: string;
  count: number;
  notify: "sent" | "failed" | "none";
  notifyError?: string;
  /** Team replies carried to the shopper's own WhatsApp after they left the page. */
  forward?: "sent" | "failed";
  forwardError?: string;
  /** The shopper last wrote from WhatsApp, so replies go there. */
  waActive?: boolean;
  /** The shopper left the page and the team was handed a link to carry on from its own WhatsApp. */
  handoff?: boolean;
  /** lastAt of the shopper message the team was already told about when the shopper left. */
  leftFor?: string;
};

/** Website chat: a WhatsApp number is required, so a reply can reach the shopper after they leave. */
export const chatPhoneOk = (raw: string) => {
  const d = (raw || "").replace(/[^\d]/g, "");
  return d.length >= 7 && d.length <= 15;
};
