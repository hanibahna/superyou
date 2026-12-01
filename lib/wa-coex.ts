import "server-only";

// WhatsApp Business app "Coexistence": the team's WhatsApp Business app number (70 777 608) joins the
// shop's Cloud API without leaving the phone. Meta's Embedded Signup (featureType
// whatsapp_business_app_onboarding) returns a code plus the new WhatsApp Business account and phone
// number ids; this finishes the job: token exchange, webhook subscription, and the contacts and chat
// history sync Meta requires within 24 hours. The shop keeps sending from the old number until the
// ids in Vercel (WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_WABA_ID) are switched.

import { db } from "@/lib/db";

const G = "https://graph.facebook.com/v23.0";
export const COEX_APP_ID = process.env.META_APP_ID || "1165563526123411";
export const COEX_CONFIG_ID = process.env.META_ES_CONFIG_ID || "1876349553370745";
const KEY = "wa:coex";

export type CoexState = {
  at: string; wabaId: string; phoneId: string; display?: string; name?: string;
  steps: { step: string; ok: boolean; detail?: string }[];
  shopTokenWorks?: boolean;
};

async function g(path: string, token: string, init?: RequestInit) {
  const r = await fetch(`${G}/${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.body ? { "Content-Type": "application/json" } : {}) }, cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.error_user_msg || d?.error?.message || `Error ${r.status}`);
  return d;
}

export async function coexStatus(): Promise<CoexState | null> {
  const raw = await db.cmd<string | null>(["GET", KEY]).catch(() => null);
  return raw ? (JSON.parse(raw) as CoexState) : null;
}

export async function finishCoex(input: { code: string; wabaId: string; phoneId: string }): Promise<CoexState> {
  const st: CoexState = { at: new Date().toISOString(), wabaId: input.wabaId, phoneId: input.phoneId, steps: [] };
  const step = async (name: string, fn: () => Promise<string | void>) => {
    try { st.steps.push({ step: name, ok: true, detail: (await fn()) || undefined }); }
    catch (e) { st.steps.push({ step: name, ok: false, detail: (e as Error).message.slice(0, 300) }); }
  };
  // 1. The code becomes a business token (needs the app secret in Vercel: META_APP_SECRET).
  let token = "";
  await step("Exchange the sign-up code for a token", async () => {
    const secret = process.env.META_APP_SECRET || process.env.WHATSAPP_APP_SECRET;
    if (!secret) throw new Error("Add META_APP_SECRET (the app secret from Meta → App settings → Basic) in Vercel, then press Finish again");
    const r = await fetch(`${G}/oauth/access_token?client_id=${COEX_APP_ID}&client_secret=${encodeURIComponent(secret)}&code=${encodeURIComponent(input.code)}`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.access_token) throw new Error(d?.error?.message || "Meta refused the code (it works once, within a few minutes)");
    token = d.access_token as string;
    await db.cmd(["SET", `${KEY}:token`, token, "EX", 55 * 86400]); // server only, never shown
  });
  if (token) {
    await step("Read the connected number", async () => {
      const d = await g(`${input.phoneId}?fields=display_phone_number,verified_name,platform_type,is_on_biz_app`, token);
      st.display = d.display_phone_number; st.name = d.verified_name;
      return `${d.display_phone_number} · ${d.verified_name}${d.is_on_biz_app ? " · on the WhatsApp Business app" : ""}`;
    });
    await step("Send this number's messages to the shop (webhook)", async () => { await g(`${input.wabaId}/subscribed_apps`, token, { method: "POST" }); });
    await step("Copy the phone's contacts to the shop", async () => { await g(`${input.phoneId}/smb_app_data`, token, { method: "POST", body: JSON.stringify({ messaging_product: "whatsapp", sync_type: "smb_app_state_sync" }) }); });
    await step("Copy the phone's chat history to the shop", async () => { await g(`${input.phoneId}/smb_app_data`, token, { method: "POST", body: JSON.stringify({ messaging_product: "whatsapp", sync_type: "history" }) }); });
  }
  // 2. Can the shop's own long-lived token send from it? (else: assign the system user in Business Settings)
  if (process.env.WHATSAPP_TOKEN) {
    try { await g(`${input.phoneId}?fields=id`, process.env.WHATSAPP_TOKEN); st.shopTokenWorks = true; } catch { st.shopTokenWorks = false; }
  }
  await db.cmd(["SET", KEY, JSON.stringify(st)]);
  return st;
}
