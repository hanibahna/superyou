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
});

/** What the browser gets (no team numbers, no template). */
export type PublicChat = Pick<ChatConfig, "mode" | "number" | "title" | "greeting" | "hours" | "choices">;
export const publicChat = (c: ChatConfig, liveReady: boolean): PublicChat => ({
  mode: c.mode === "live" && !liveReady ? "popup" : c.mode,
  number: c.number, title: c.title, greeting: c.greeting, hours: c.hours, choices: c.choices,
});

export type ChatMsg = { from: "you" | "team"; text: string; at: string };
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
};
