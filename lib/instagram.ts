import "server-only";

// Posting to Instagram (@superyoulb) through the Instagram API (Meta app "SuperYou Shop Messages", Instagram login).
// The token comes from IG_ACCESS_TOKEN in Vercel (pasted by the owner). It lasts 60 days, so it is refreshed here
// every few days and the fresh one kept in the database; the env value is only the starting point.
// Only images hosted on our own site can be posted.

import { db } from "@/lib/db";

// Two kinds of token work: an Instagram-login token ("IG…", graph.instagram.com, 60 days, refreshed here) or a
// system-user token from the app's Unified login configuration ("EAA…", graph.facebook.com, never expires).
const IG_ID = () => process.env.IG_USER_ID?.trim() || "17841430991571018"; // @superyoulb's Instagram account id (public)
const isIg = (t: string) => t.startsWith("IG");
const api = (t: string) => (isIg(t) ? "https://graph.instagram.com/v21.0" : "https://graph.facebook.com/v21.0");
const KEY = "ig:token";
const REFRESH_AFTER = 7 * 86400_000;

type Stored = { token: string; at: number; from: string };

export const IG_APP_ID = "1165563526123411"; // Meta app "SuperYou Shop Messages" (public)
export const IG_CONFIG_ID = process.env.IG_CONFIG_ID?.trim() || "1875830430097499"; // its Instagram login configuration (public)
export const igRedirect = () => "https://www.superyoulb.com/api/admin/instagram/callback/";

/** Keeps a token from the Connect flow (the server swapped Meta's code for it). */
export async function igSaveToken(t: string) {
  await db.cmd(["SET", KEY, JSON.stringify({ token: t, at: Date.now(), from: "oauth" } satisfies Stored)]);
}

async function token(): Promise<string | null> {
  const env = process.env.IG_ACCESS_TOKEN?.trim() || "";
  const raw = await db.cmd<string | null>(["GET", KEY]).catch(() => null);
  let s: Stored | null = raw ? JSON.parse(raw) : null;
  // A newly pasted env token replaces the stored one.
  if (env && (!s || (s.from !== "oauth" && s.from !== env.slice(-12)))) s = { token: env, at: Date.now(), from: env.slice(-12) };
  if (!s) return null;
  if (isIg(s.token) && Date.now() - s.at > REFRESH_AFTER) {
    const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(s.token)}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null) as { access_token?: string } | null;
    if (r?.access_token) s = { token: r.access_token, at: Date.now(), from: s.from };
  }
  await db.cmd(["SET", KEY, JSON.stringify(s)]).catch(() => null);
  return s.token;
}

async function call<T>(path: string, params: Record<string, string>, method: "GET" | "POST" = "GET"): Promise<T> {
  const t = await token();
  if (!t) throw new Error("Instagram isn't connected: add IG_ACCESS_TOKEN in Vercel");
  const q = new URLSearchParams({ ...params, access_token: t });
  const base = api(t);
  const r = await fetch(method === "GET" ? `${base}/${path}?${q}` : `${base}/${path}`, { method, cache: "no-store", ...(method === "POST" ? { body: q } : {}) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message || `Instagram error ${r.status}`);
  return j;
}

export async function igAccount() {
  if (!process.env.IG_ACCESS_TOKEN && !(await db.cmd<string | null>(["GET", KEY]).catch(() => null))) return null;
  const t = await token();
  if (!t) return null;
  if (isIg(t)) return call<{ user_id: string; username: string }>("me", { fields: "user_id,username" });
  const a = await call<{ id: string; username: string }>(IG_ID(), { fields: "id,username" });
  return { user_id: a.id, username: a.username };
}

const OURS = /^https:\/\/(www\.)?superyoulb\.com\//;

/** Posts one picture with its caption; returns the post's id and link. */
export async function igPostImage(imageUrl: string, caption: string) {
  if (!OURS.test(imageUrl)) throw new Error("Only pictures from superyoulb.com can be posted");
  const me = (await igAccount())!;
  const box = await call<{ id: string }>(`${me.user_id}/media`, { image_url: imageUrl, caption: caption.slice(0, 2200) }, "POST");
  // Instagram fetches the picture first; wait until it's ready (usually a few seconds).
  for (let i = 0; i < 15; i++) {
    const s = await call<{ status_code?: string }>(box.id, { fields: "status_code" });
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram couldn't take the picture (${s.status_code})`);
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  const post = await call<{ id: string }>(`${me.user_id}/media_publish`, { creation_id: box.id }, "POST");
  const link = await call<{ permalink?: string }>(post.id, { fields: "permalink" }).catch(() => ({ permalink: undefined }));
  return { id: post.id, link: link.permalink };
}

async function ready(id: string, what: string) {
  for (let i = 0; i < 30; i++) {
    const s = await call<{ status_code?: string; status?: string }>(id, { fields: "status_code,status" });
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram couldn't take the ${what} (${s.status || s.status_code})`);
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  throw new Error(`Instagram is still processing the ${what}: try again in a few minutes`);
}

/** A carousel post (2 to 10 pictures from superyoulb.com, in order) with one caption. */
export async function igPostCarousel(images: string[], caption: string) {
  if (images.length < 2 || images.length > 10) throw new Error("A carousel takes 2 to 10 pictures");
  if (images.some((u) => !OURS.test(u))) throw new Error("Only pictures from superyoulb.com can be posted");
  const me = (await igAccount())!;
  const kids: string[] = [];
  for (const u of images) {
    const c = await call<{ id: string }>(`${me.user_id}/media`, { image_url: u, is_carousel_item: "true" }, "POST");
    await ready(c.id, "picture");
    kids.push(c.id);
  }
  const box = await call<{ id: string }>(`${me.user_id}/media`, { media_type: "CAROUSEL", children: kids.join(","), caption: caption.slice(0, 2200) }, "POST");
  await ready(box.id, "carousel");
  const post = await call<{ id: string }>(`${me.user_id}/media_publish`, { creation_id: box.id }, "POST");
  const link = await call<{ permalink?: string }>(post.id, { fields: "permalink" }).catch(() => ({ permalink: undefined }));
  return { id: post.id, link: link.permalink };
}

/** A Reel from a superyoulb.com video (MP4, H.264/AAC, 9:16). Instagram processes videos for up to a few minutes. */
/** Stories live right now (last 24 h). */
export async function igStories() {
  const me = (await igAccount())!;
  const r = await call<{ data?: { id: string; media_type?: string; timestamp?: string; media_url?: string }[] }>(`${me.user_id}/stories`, { fields: "id,media_type,timestamp" });
  return r.data ?? [];
}

/** A Story (image or video). Stories have no caption; link stickers can only be added in the app. */
export async function igPostStory(url: string, kind: "image" | "video") {
  if (!OURS.test(url)) throw new Error("Only files from superyoulb.com can be posted");
  const me = (await igAccount())!;
  const box = await call<{ id: string }>(`${me.user_id}/media`, { media_type: "STORIES", ...(kind === "video" ? { video_url: url } : { image_url: url }) }, "POST");
  for (let i = 0; i < 50; i++) {
    const s = await call<{ status_code?: string; status?: string }>(box.id, { fields: "status_code,status" });
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram couldn't take the story (${s.status || s.status_code})`);
    if (i === 49) throw new Error("Instagram is still processing the story: try again in a few minutes");
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  const post = await call<{ id: string }>(`${me.user_id}/media_publish`, { creation_id: box.id }, "POST");
  return { id: post.id };
}

export async function igPostReel(videoUrl: string, caption: string, cover?: string) {
  if (!OURS.test(videoUrl)) throw new Error("Only videos from superyoulb.com can be posted");
  if (cover && !OURS.test(cover)) throw new Error("Only covers from superyoulb.com can be used");
  const me = (await igAccount())!;
  const box = await call<{ id: string }>(`${me.user_id}/media`, { media_type: "REELS", video_url: videoUrl, caption: caption.slice(0, 2200), share_to_feed: "true", ...(cover ? { cover_url: cover } : { thumb_offset: "0" }) }, "POST");
  for (let i = 0; i < 50; i++) {
    const s = await call<{ status_code?: string; status?: string }>(box.id, { fields: "status_code,status" });
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram couldn't take the video (${s.status || s.status_code})`);
    if (i === 49) throw new Error("Instagram is still processing the video: try again in a few minutes");
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  const post = await call<{ id: string }>(`${me.user_id}/media_publish`, { creation_id: box.id }, "POST");
  const link = await call<{ permalink?: string }>(post.id, { fields: "permalink" }).catch(() => ({ permalink: undefined }));
  return { id: post.id, link: link.permalink };
}


/** Remove one of our Instagram posts (Meta allows this for media the app published). */
export async function igDelete(id: string) {
  if (!/^\d{5,25}$/.test(id)) throw new Error("Bad id");
  const t = await token();
  if (!t) throw new Error("Instagram isn't connected");
  const r = await fetch(`${api(t)}/${id}?${new URLSearchParams({ access_token: t })}`, { method: "DELETE", cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message || `Instagram error ${r.status}`);
  return { deleted: j.success !== false };
}
