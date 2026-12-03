import "server-only";

// Ads in Meta Ads Manager (Facebook + Instagram) straight from Admin → Ad maker.
// Everything is created PAUSED: nothing spends until someone switches it on in Ads Manager.
// Token: the one from "Connect Meta ads" (needs ads_management), else the Instagram one if it happens to have it.

import { db } from "@/lib/db";
import { IG_APP_ID } from "@/lib/instagram";

const G = "https://graph.facebook.com/v21.0";
const ADS_KEY = "meta:ads:token";
const IG_KEY = "ig:token";
export const PAGE_ID = () => process.env.META_PAGE_ID?.trim() || "1554637411056624"; // SuperYou Facebook Page (public id)
const IG_USER = () => process.env.IG_USER_ID?.trim() || "17841430991571018"; // @superyoulb
const BUSINESS = "1778658399909190"; // superyoulb business portfolio (public id)
export const ADS_CONFIG_ID = () => process.env.META_ADS_CONFIG_ID?.trim() || "3090244751329812"; // "SuperYou Ads (Ad maker)" login configuration (public)

export const NEEDED = ["ads_management"];

const appSecret = () => [process.env.WHATSAPP_APP_SECRET, process.env.META_APP_SECRET].map((v) => v?.trim()).find((v) => v && /^[a-f0-9]{32}$/i.test(v));

export async function adsSaveToken(t: string) {
  await db.cmd(["SET", ADS_KEY, JSON.stringify({ token: t, at: Date.now() })]);
}

async function tokens(): Promise<string[]> {
  const out: string[] = [];
  for (const k of [ADS_KEY, IG_KEY]) {
    const raw = await db.cmd<string | null>(["GET", k]).catch(() => null);
    const t = raw ? (JSON.parse(raw) as { token?: string }).token : undefined;
    if (t && t.startsWith("EAA") && !out.includes(t)) out.push(t);
  }
  return out;
}

/** What a token may do (Meta's debug_token, checked with the app secret). */
async function scopesOf(t: string): Promise<string[]> {
  const s = appSecret();
  if (!s) return [];
  const r = await fetch(`${G}/debug_token?${new URLSearchParams({ input_token: t, access_token: `${IG_APP_ID}|${s}` })}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null) as { data?: { scopes?: string[]; is_valid?: boolean } } | null;
  return r?.data?.is_valid ? r.data.scopes ?? [] : [];
}

/** The first stored token that can manage ads. */
async function adsToken(): Promise<string | null> {
  for (const t of await tokens()) if ((await scopesOf(t)).includes("ads_management")) return t;
  return null;
}

async function call<T>(t: string, path: string, params: Record<string, string> = {}, method: "GET" | "POST" = "GET"): Promise<T> {
  const q = new URLSearchParams({ ...params, access_token: t });
  const r = await fetch(method === "GET" ? `${G}/${path}?${q}` : `${G}/${path}`, { method, cache: "no-store", ...(method === "POST" ? { body: q } : {}) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; error_user_msg?: string; error_user_title?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || `Meta error ${r.status}`);
  return j;
}

type Account = { id: string; account_id: string; name: string; currency: string; account_status: number; funding_source?: string };

async function adAccount(t: string): Promise<Account | null> {
  const want = process.env.META_AD_ACCOUNT?.trim().replace(/^act_/, "");
  const fields = "account_id,name,currency,account_status,funding_source";
  const lists = await Promise.all([
    call<{ data: Account[] }>(t, "me/adaccounts", { fields, limit: "50" }).catch(() => ({ data: [] as Account[] })),
    call<{ data: Account[] }>(t, `${BUSINESS}/owned_ad_accounts`, { fields, limit: "50" }).catch(() => ({ data: [] as Account[] })),
  ]);
  const all = [...lists[0].data, ...lists[1].data];
  return all.find((a) => a.account_id === want) ?? all.find((a) => /superyou/i.test(a.name)) ?? all[0] ?? null;
}

export async function adsStatus() {
  const toks = await tokens();
  const scopes = [...new Set((await Promise.all(toks.map(scopesOf))).flat())];
  const t = await adsToken();
  const acct = t ? await adAccount(t).catch(() => null) : null;
  const page = t ? await call<{ id: string; name: string }>(t, PAGE_ID(), { fields: "id,name" }).catch((e) => ({ id: PAGE_ID(), name: "", error: (e as Error).message })) : null;
  return {
    connected: !!t,
    missing: NEEDED.filter((s) => !scopes.includes(s)),
    canConnect: !!ADS_CONFIG_ID(),
    account: acct && { id: acct.account_id, name: acct.name, currency: acct.currency, active: acct.account_status === 1, hasPayment: !!acct.funding_source },
    page,
  };
}

export type NewAd = {
  png: string; // data:image/png;base64,…
  link: string; // product page on superyoulb.com
  name: string; // campaign/ad name
  headline: string;
  text: string; // primary text
  dailyUsd: number;
  days: number;
  ageMin?: number;
};

const OURS = /^https:\/\/(www\.)?superyoulb\.com\//;

/** Creates campaign → ad set → creative → ad, all PAUSED, and returns their ids and the Ads Manager link. */
export async function createPausedAd(a: NewAd) {
  if (!OURS.test(a.link)) throw new Error("The ad must link to superyoulb.com");
  if (!(a.dailyUsd >= 1 && a.dailyUsd <= 200)) throw new Error("Daily budget must be between $1 and $200");
  if (!(a.days >= 1 && a.days <= 60)) throw new Error("Run time must be 1 to 60 days");
  const b64 = a.png.replace(/^data:image\/(png|jpeg);base64,/, "");
  if (!b64 || b64.length > 12_000_000) throw new Error("Missing or too large picture");
  const t = await adsToken();
  if (!t) throw new Error("Meta ads aren't connected yet (needs the ads_management permission)");
  const acct = await adAccount(t);
  if (!acct) throw new Error("No ad account found for this connection");
  const act = `act_${acct.account_id}`;
  const name = a.name.slice(0, 80);

  const img = await call<{ images: Record<string, { hash: string }> }>(t, `${act}/adimages`, { bytes: b64 }, "POST");
  const hash = Object.values(img.images)[0]?.hash;
  if (!hash) throw new Error("Meta didn't accept the picture");

  // Budget on the campaign (Meta spreads it); cents in the account's currency (USD).
  const campaign = await call<{ id: string }>(t, `${act}/campaigns`, {
    name: `SuperYou · ${name}`, objective: "OUTCOME_TRAFFIC", status: "PAUSED", special_ad_categories: "[]",
    daily_budget: String(Math.round(a.dailyUsd * 100)), bid_strategy: "LOWEST_COST_WITHOUT_CAP",
  }, "POST");

  const start = new Date(Date.now() + 10 * 60_000);
  const end = new Date(start.getTime() + a.days * 86400_000);
  const adset = await call<{ id: string }>(t, `${act}/adsets`, {
    name: `${name} · Lebanon`, campaign_id: campaign.id, status: "PAUSED",
    optimization_goal: "LANDING_PAGE_VIEWS", billing_event: "IMPRESSIONS", destination_type: "WEBSITE",
    targeting: JSON.stringify({ geo_locations: { countries: ["LB"] }, age_min: Math.max(18, a.ageMin ?? 18), age_max: 65 }),
    start_time: start.toISOString(), end_time: end.toISOString(),
  }, "POST");

  const story = (igField: string) => JSON.stringify({
    page_id: PAGE_ID(), [igField]: IG_USER(),
    link_data: { image_hash: hash, link: a.link, message: a.text.slice(0, 600), name: a.headline.slice(0, 120), call_to_action: { type: "SHOP_NOW", value: { link: a.link } } },
  });
  // Newer API versions call the Instagram account instagram_user_id, older ones instagram_actor_id.
  const creative = await call<{ id: string }>(t, `${act}/adcreatives`, { name, object_story_spec: story("instagram_user_id") }, "POST")
    .catch(() => call<{ id: string }>(t, `${act}/adcreatives`, { name, object_story_spec: story("instagram_actor_id") }, "POST"));

  const ad = await call<{ id: string }>(t, `${act}/ads`, { name, adset_id: adset.id, creative: JSON.stringify({ creative_id: creative.id }), status: "PAUSED" }, "POST");

  return {
    campaign: campaign.id, adset: adset.id, ad: ad.id,
    link: `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${acct.account_id}&business_id=${BUSINESS}&selected_ad_ids=${ad.id}`,
    hasPayment: !!acct.funding_source,
  };
}
