import "server-only";

import { put } from "@vercel/blob";
import { db } from "@/lib/db";
import { getIndex, getTaxonomy, newId } from "@/lib/catalog";
import type { VideoItem } from "@/lib/site";
import { getVideoLibrary, saveVideoLibrary } from "@/lib/site-store";
import { siteUrl } from "@/lib/seo";
import { suggestTags } from "@/lib/video-tags";

// TikTok account connection (Login Kit + Display API): reads the account's public videos and
// brings them into the Video library, where they are tagged to products ("Shop this").
// Needs TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET (from developers.tiktok.com) in Vercel.

const AUTH = "tiktok:auth";
const API = "https://open.tiktokapis.com/v2";

export type TikTokAuth = {
  openId: string; name: string; avatar?: string; profileUrl?: string;
  accessToken: string; refreshToken: string; expiresAt: number; refreshExpiresAt: number;
  connectedAt: string; lastSync?: string; lastError?: string;
};

// Keys pasted into Vercel can carry a stray space or line break; TikTok rejects them, so trim.
const KEY = () => (process.env.TIKTOK_CLIENT_KEY ?? "").trim();
const SECRET = () => (process.env.TIKTOK_CLIENT_SECRET ?? "").trim();
export const tiktokConfigured = () => !!(KEY() && SECRET());
export const redirectUri = () => `${siteUrl()}/api/admin/tiktok/callback/`;

export async function getTikTok(): Promise<TikTokAuth | null> {
  const raw = await db.cmd<string | null>(["GET", AUTH]).catch(() => null);
  return raw ? (JSON.parse(raw) as TikTokAuth) : null;
}
const saveTikTok = (a: TikTokAuth) => db.cmd(["SET", AUTH, JSON.stringify(a)]);
export const disconnectTikTok = () => db.cmd(["DEL", AUTH]);

export function authUrl(state: string) {
  const q = new URLSearchParams({ client_key: KEY(), scope: "user.info.basic,user.info.profile,video.list", response_type: "code", redirect_uri: redirectUri(), state });
  return `https://www.tiktok.com/v2/auth/authorize/?${q}`;
}

async function token(body: Record<string, string>) {
  const r = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: KEY(), client_secret: SECRET(), ...body }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(j.error_description || j.error || `TikTok sign-in failed (HTTP ${r.status})`);
  return j as { access_token: string; refresh_token: string; expires_in: number; refresh_expires_in: number; open_id: string };
}

const fromToken = (t: Awaited<ReturnType<typeof token>>) => ({
  accessToken: t.access_token, refreshToken: t.refresh_token, openId: t.open_id,
  expiresAt: Date.now() + (t.expires_in - 120) * 1000, refreshExpiresAt: Date.now() + t.refresh_expires_in * 1000,
});

/** Finishes the sign-in: swaps the code for tokens and reads the profile. */
export async function connectTikTok(code: string) {
  const t = fromToken(await token({ code, grant_type: "authorization_code", redirect_uri: redirectUri() }));
  const u = await profile(t.accessToken).catch(() => null);
  const a: TikTokAuth = { ...t, name: u?.display_name || "TikTok account", avatar: u?.avatar_url, profileUrl: u?.profile_deep_link, connectedAt: new Date().toISOString() };
  await saveTikTok(a);
  return a;
}

async function profile(access: string) {
  const r = await fetch(`${API}/user/info/?fields=open_id,display_name,avatar_url,profile_deep_link`, { headers: { Authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15000) });
  const j = await r.json();
  return j?.data?.user as { display_name?: string; avatar_url?: string; profile_deep_link?: string } | undefined;
}

/** A valid access token, refreshed when it has run out (access lasts a day, refresh a year). */
async function access(a: TikTokAuth) {
  if (Date.now() < a.expiresAt) return a;
  if (Date.now() > a.refreshExpiresAt) throw new Error("The TikTok connection has expired. Connect the account again.");
  const next = { ...a, ...fromToken(await token({ grant_type: "refresh_token", refresh_token: a.refreshToken })) };
  await saveTikTok(next);
  return next;
}

// Videos about prescription medicines come in switched off (the shop makes no medical claims); switch one on in the Video library if wanted.
export const RX = /doxycycline|isotretinoin|accutane|roaccutane|tretinoin|adapalene|trifarotene|differin|aklief|antibiotic|minoxidil|finasteride|spironolactone|blood ?test|prescription/i;

type TtVideo = { id: string; title?: string; video_description?: string; cover_image_url?: string; share_url?: string; create_time?: number };

async function listVideos(at: string, pages = 3): Promise<TtVideo[]> {
  const out: TtVideo[] = [];
  let cursor: number | undefined;
  for (let i = 0; i < pages; i++) {
    const r = await fetch(`${API}/video/list/?fields=id,title,video_description,cover_image_url,share_url,create_time`, {
      method: "POST", headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
      body: JSON.stringify({ max_count: 20, ...(cursor ? { cursor } : {}) }), signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    if (j?.error?.code && j.error.code !== "ok") throw new Error(j.error.message || j.error.code);
    out.push(...(j?.data?.videos ?? []));
    if (!j?.data?.has_more) break;
    cursor = j.data.cursor;
  }
  return out;
}

/** TikTok cover links expire after a few hours, so covers are copied to our own storage. */
async function keepCover(id: string, src?: string) {
  if (!src) return "";
  try {
    const r = await fetch(src, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return "";
    const b = await put(`tiktok/${id}.jpg`, await r.arrayBuffer(), { access: "public", addRandomSuffix: false, allowOverwrite: true, contentType: r.headers.get("content-type") || "image/jpeg" });
    return b.url;
  } catch { return ""; }
}

/** Brings new TikTok videos into the Video library, tagged by their captions. */
export async function syncTikTok(): Promise<{ added: number; removed?: number; total: number; error?: string }> {
  const a0 = await getTikTok();
  if (!a0) return { added: 0, total: 0, error: "No TikTok account connected" };
  try {
    const a = await access(a0);
    const [vids, lib, tax, idx] = await Promise.all([listVideos(a.accessToken), getVideoLibrary(), getTaxonomy(), getIndex()]);
    const brands = Array.from(new Set(idx.all.map((p) => p.brand)));
    const have = new Set(lib.items.map((i) => i.url.match(/video\/(\d+)/)?.[1]).filter(Boolean));
    // One entry per TikTok video: drop repeats already in the library (keeping the first, with
    // any products linked to its copies), and skip videos TikTok returns more than once.
    const tid = (u: string) => u.match(/tiktok\.com\/.*video\/(\d+)/)?.[1];
    const first = new Map<string, VideoItem>();
    const before = lib.items.length;
    lib.items = lib.items.filter((i) => {
      const id = tid(i.url);
      if (!id) return true;
      const f = first.get(id);
      if (!f) { first.set(id, i); return true; }
      f.products = Array.from(new Set([...f.products, ...i.products]));
      return false;
    });
    let removed = before - lib.items.length;
    // One-off (29 Nov 2026): TikTok videos about prescription medicines already in the library are switched off once.
    if ((await db.cmd<string | null>(["SET", "mig:tiktok-rx-off-20261129", "1", "NX"]).catch(() => null)) === "OK") {
      for (const i of lib.items) if (i.enabled && i.source?.startsWith("tiktok:") && RX.test(i.title)) { i.enabled = false; removed++; }
    }
    let added = 0;
    for (const v of vids.slice().reverse()) {
      if (have.has(v.id)) continue;
      have.add(v.id);
      const url = (v.share_url ?? "").split("?")[0] || `https://www.tiktok.com/@_/video/${v.id}`;
      const title = (v.title || v.video_description || "").replace(/\s+/g, " ").trim().slice(0, 200);
      const item: VideoItem = {
        id: newId(), url, title, thumbnail: await keepCover(v.id, v.cover_image_url),
        ...suggestTags(title, tax, brands), products: [], enabled: !RX.test(title), source: `tiktok:${a.openId}`,
        addedAt: v.create_time ? new Date(v.create_time * 1000).toISOString() : new Date().toISOString(),
      };
      lib.items.unshift(item);
      added++;
    }
    if (added || removed) await saveVideoLibrary(lib);
    await saveTikTok({ ...(await getTikTok() ?? a), lastSync: new Date().toISOString(), lastError: undefined });
    return { added, removed, total: vids.length };
  } catch (e) {
    const error = (e as Error).message;
    await saveTikTok({ ...a0, lastError: error }).catch(() => null);
    return { added: 0, total: 0, error };
  }
}
