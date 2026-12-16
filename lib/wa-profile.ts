import "server-only";

// The website WhatsApp number's public face: business profile (picture, about, description,
// website, email, address, category), the display name request, and the welcome message
// sent when someone opens a chat with us for the first time (Meta "request_welcome").

import { db } from "@/lib/db";
import { getSettings } from "@/lib/site-store";

const META = "https://graph.facebook.com/v21.0";
const pid = () => process.env.WHATSAPP_PHONE_NUMBER_ID;
const auth = () => ({ Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` });

export type WaProfile = { about: string; description: string; email: string; address: string; websites: string[]; vertical: string; profile_picture_url?: string };
export type WaWelcome = { enabled: boolean; text: string; prompts: string[] };
export type WaNumber = { verified_name?: string; display_phone_number?: string; name_status?: string; new_name_status?: string; quality_rating?: string };

export const VERTICALS: [string, string][] = [
  ["BEAUTY", "Beauty, spa and salon"], ["RETAIL", "Shopping and retail"], ["HEALTH", "Medical and health"], ["OTHER", "Other"],
];

export async function welcomeDefaults(): Promise<WaWelcome> {
  const s = await getSettings().catch(() => null);
  const hours = s?.store.openingHours || "Mon–Sat 9:00–19:00";
  return {
    enabled: true,
    text:
      "Hi, welcome to SuperYou 👋\n" +
      "Original skin care, make up, hair and baby care, delivered all over Lebanon in 2–5 days. Pay on delivery.\n\n" +
      "How can we help?\n" +
      "• Ask our pharmacist about a product or a routine, for free\n" +
      "• Track an order: send us your order number\n" +
      "• Shop online: https://superyoulb.com\n\n" +
      `We reply ${hours}.\n\n` +
      "أهلاً بك في SuperYou! اكتب لنا بالعربي أو بالإنكليزي ومنرد عليك بأقرب وقت.",
    prompts: ["Ask the pharmacist about a product", "Where is my order?", "What's on sale today?", "Help me choose a gift"],
  };
}

export async function profileDefaults(): Promise<WaProfile> {
  const s = await getSettings().catch(() => null);
  return {
    about: "Original beauty & parapharmacy in Lebanon · superyoulb.com",
    description:
      "SuperYou is an online beauty and parapharmacy shop in Lebanon. Original skin care, make up, hair, baby care and supplements from trusted brands, " +
      "with free advice from our pharmacist. Delivery all over Lebanon in 2–5 days, pay on delivery" + (s?.delivery.freeThreshold ? `, free delivery over $${s.delivery.freeThreshold}` : "") + ". Shop at superyoulb.com or chat with us here.",
    email: s?.store.email || "",
    address: s?.store.address || "Beirut, Lebanon",
    websites: ["https://superyoulb.com"],
    vertical: "BEAUTY",
  };
}

async function meta(path: string, init?: RequestInit) {
  const r = await fetch(`${META}/${path}`, { ...init, headers: { ...auth(), ...(init?.body && typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...(init?.headers ?? {}) }, cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.error_user_msg || d?.error?.error_data?.details || d?.error?.message || `Error ${r.status}`);
  return d;
}

export function waReady() { return !!(pid() && process.env.WHATSAPP_TOKEN); }

export async function readAll() {
  const [p, n, a, w] = await Promise.allSettled([
    meta(`${pid()}/whatsapp_business_profile?fields=about,address,description,email,profile_picture_url,websites,vertical`),
    meta(`${pid()}?fields=verified_name,display_phone_number,name_status,new_name_status,quality_rating`),
    meta(`${pid()}?fields=conversational_automation`),
    getWelcome(),
  ]);
  return {
    profile: p.status === "fulfilled" ? (p.value?.data?.[0] as WaProfile) : null,
    profileError: p.status === "rejected" ? (p.reason as Error).message : undefined,
    number: n.status === "fulfilled" ? (n.value as WaNumber) : null,
    automation: a.status === "fulfilled" ? a.value?.conversational_automation ?? null : null,
    welcome: w.status === "fulfilled" ? w.value : await welcomeDefaults(),
    defaults: { profile: await profileDefaults(), welcome: await welcomeDefaults() },
  };
}

export async function saveProfile(p: Partial<WaProfile>) {
  const body: Record<string, unknown> = { messaging_product: "whatsapp" };
  for (const k of ["about", "description", "email", "address", "vertical"] as const) if (p[k] !== undefined) body[k] = p[k];
  if (p.websites) body.websites = p.websites.filter(Boolean).slice(0, 2);
  return meta(`${pid()}/whatsapp_business_profile`, { method: "POST", body: JSON.stringify(body) });
}

/** Upload a picture from our site (Resumable Upload API) and make it the profile photo. */
export async function setPicture(url: string) {
  const app = process.env.META_APP_ID || "1165563526123411";
  const img = await fetch(url, { cache: "no-store" });
  if (!img.ok) throw new Error("Couldn't load the picture");
  const type = img.headers.get("content-type")?.split(";")[0] || "image/jpeg";
  if (!/^image\/(jpeg|png)$/.test(type)) throw new Error("The picture must be a JPG or PNG");
  const bytes = Buffer.from(await img.arrayBuffer());
  const oauth = { Authorization: `OAuth ${process.env.WHATSAPP_TOKEN}` };
  const s = await fetch(`${META}/${app}/uploads?file_name=profile.${type === "image/png" ? "png" : "jpg"}&file_length=${bytes.length}&file_type=${type}`, { method: "POST", headers: oauth });
  const sd = await s.json().catch(() => ({}));
  if (!s.ok || !sd.id) throw new Error(sd?.error?.message || "Meta upload session failed");
  const u = await fetch(`${META}/${sd.id}`, { method: "POST", headers: { ...oauth, file_offset: "0", "Content-Type": "application/octet-stream" }, body: bytes });
  const ud = await u.json().catch(() => ({}));
  if (!u.ok || !ud.h) throw new Error(ud?.error?.message || "Meta upload failed");
  return meta(`${pid()}/whatsapp_business_profile`, { method: "POST", body: JSON.stringify({ messaging_product: "whatsapp", profile_picture_handle: ud.h }) });
}

/** Ask Meta to change the display name (Meta reviews it; the number keeps its old name until approved). */
export async function requestName(name: string) {
  return meta(`${pid()}?new_display_name=${encodeURIComponent(name)}`, { method: "POST" });
}

export async function getWelcome(): Promise<WaWelcome> {
  const raw = await db.cmd<string | null>(["GET", "wa:welcome"]);
  if (!raw) return welcomeDefaults();
  try { return { ...(await welcomeDefaults()), ...(JSON.parse(raw) as WaWelcome) }; } catch { return welcomeDefaults(); }
}

/** Save the welcome message and tell Meta to send us "request_welcome" (plus the tap-to-ask questions). */
export async function saveWelcome(w: WaWelcome) {
  await db.cmd(["SET", "wa:welcome", JSON.stringify(w)]);
  return meta(`${pid()}/conversational_automation`, { method: "POST", body: JSON.stringify({ enable_welcome_message: w.enabled, prompts: w.prompts.filter(Boolean).slice(0, 4).map((x) => x.slice(0, 80)) }) });
}

/** Webhook: someone opened a chat with us for the first time. */
export async function sendWelcome(to: string) {
  const w = await getWelcome();
  if (!w.enabled || !w.text.trim()) return false;
  const { sendText } = await import("@/lib/whatsapp");
  const r = await sendText(to, w.text, "welcome");
  return !r.error;
}
