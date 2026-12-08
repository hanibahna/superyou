import "server-only";

// Post to the SuperYou Facebook Page: Stories, Reels and feed videos, from videos hosted on superyoulb.com.
// Uses a Page access token taken from a stored Meta token (Connect Instagram / Connect Meta ads) that has
// pages_manage_posts on the Page. Nothing is posted unless an admin asks for it.
import { db } from "@/lib/db";
import { IG_APP_ID } from "@/lib/instagram";
import { PAGE_ID } from "@/lib/meta-ads";

const G = "https://graph.facebook.com/v21.0";
const OURS = /^https:\/\/www\.superyoulb\.com\//;
const appSecret = () => [process.env.WHATSAPP_APP_SECRET, process.env.META_APP_SECRET].map((v) => v?.trim()).find((v) => v && /^[a-f0-9]{32}$/i.test(v));

async function storedTokens(): Promise<string[]> {
  const out: string[] = [];
  const env = process.env.META_PAGE_TOKEN?.trim();
  if (env) out.push(env);
  for (const k of ["meta:page:token", "meta:ads:token", "ig:token"]) {
    const raw = await db.cmd<string | null>(["GET", k]).catch(() => null);
    const t = raw ? (JSON.parse(raw) as { token?: string }).token : undefined;
    if (t && t.startsWith("EAA") && !out.includes(t)) out.push(t);
  }
  const ig = process.env.IG_ACCESS_TOKEN?.trim();
  if (ig?.startsWith("EAA") && !out.includes(ig)) out.push(ig);
  return out;
}

async function scopesOf(t: string): Promise<string[]> {
  const s = appSecret();
  if (!s) return [];
  const r = (await fetch(`${G}/debug_token?${new URLSearchParams({ input_token: t, access_token: `${IG_APP_ID}|${s}` })}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null)) as { data?: { scopes?: string[]; is_valid?: boolean } } | null;
  return r?.data?.is_valid ? r.data.scopes ?? [] : [];
}

async function call<T>(t: string, path: string, params: Record<string, string> = {}, method: "GET" | "POST" = "GET"): Promise<T> {
  const q = new URLSearchParams({ ...params, access_token: t });
  const r = await fetch(method === "GET" ? `${G}/${path}?${q}` : `${G}/${path}`, { method, cache: "no-store", ...(method === "POST" ? { body: q } : {}) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; error_user_msg?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || `Meta error ${r.status}`);
  return j;
}

/** What the stored tokens can do with the Page (for the admin check). */
export async function fbStatus() {
  const toks = await storedTokens();
  const scopes = [...new Set((await Promise.all(toks.map(scopesOf))).flat())];
  let page: { name?: string; ok: boolean; error?: string } = { ok: false };
  try { const t = await pageToken(); const p = await call<{ name: string }>(t, PAGE_ID(), { fields: "name" }); page = { name: p.name, ok: true }; }
  catch (e) { page = { ok: false, error: (e as Error).message }; }
  return { tokens: toks.length, scopes: scopes.filter((s) => s.startsWith("pages_") || s.startsWith("publish_") || s === "business_management"), page };
}

/** A Page access token from the first stored token that can post on the Page. */
async function pageToken(): Promise<string> {
  for (const t of await storedTokens()) {
    const sc = await scopesOf(t);
    if (!sc.includes("pages_manage_posts")) continue;
    const r = await call<{ access_token?: string }>(t, PAGE_ID(), { fields: "access_token" }).catch(() => null);
    if (r?.access_token) return r.access_token;
  }
  throw new Error("No stored Meta token can post on the Facebook Page (needs pages_manage_posts, pages_read_engagement, pages_show_list).");
}

/** Reel or Story from a hosted video (Meta's resumable upload, fetching the file from our URL). */
async function uploadAndFinish(kind: "video_reels" | "video_stories", url: string, description?: string) {
  const pt = await pageToken();
  const start = await call<{ video_id: string; upload_url: string }>(pt, `${PAGE_ID()}/${kind}`, { upload_phase: "start" }, "POST");
  const up = await fetch(start.upload_url, { method: "POST", headers: { Authorization: `OAuth ${pt}`, file_url: url } });
  const uj = (await up.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string } };
  if (!up.ok || uj.success === false) throw new Error(uj.error?.message || `Upload failed (${up.status})`);
  const fin = await call<{ success?: boolean; post_id?: string }>(pt, `${PAGE_ID()}/${kind}`,
    { upload_phase: "finish", video_id: start.video_id, ...(kind === "video_reels" ? { video_state: "PUBLISHED", description: (description ?? "").slice(0, 2200) } : {}) }, "POST");
  return { id: fin.post_id ?? start.video_id };
}

export async function fbPost(kind: "story" | "reel" | "video", url: string, text = "") {
  if (!OURS.test(url)) throw new Error("Only videos from superyoulb.com can be posted");
  if (kind === "story") return uploadAndFinish("video_stories", url);
  if (kind === "reel") return uploadAndFinish("video_reels", url, text);
  const pt = await pageToken();
  const r = await call<{ id: string }>(pt, `${PAGE_ID()}/videos`, { file_url: url, description: text.slice(0, 5000), published: "true" }, "POST");
  return { id: r.id };
}

/** A feed post with one or more photos from superyoulb.com (several photos = one post with an album-style grid). */
export async function fbPostPhotos(urls: string[], text = "") {
  if (!urls.length || urls.some((u) => !OURS.test(u))) throw new Error("Only pictures from superyoulb.com can be posted");
  const pt = await pageToken();
  if (urls.length === 1) {
    const r = await call<{ id: string; post_id?: string }>(pt, `${PAGE_ID()}/photos`, { url: urls[0], caption: text.slice(0, 5000), published: "true" }, "POST");
    return { id: r.post_id ?? r.id };
  }
  const ids: string[] = [];
  for (const u of urls) ids.push((await call<{ id: string }>(pt, `${PAGE_ID()}/photos`, { url: u, published: "false" }, "POST")).id);
  const p: Record<string, string> = { message: text.slice(0, 5000) };
  ids.forEach((id, i) => { p[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  const r = await call<{ id: string }>(pt, `${PAGE_ID()}/feed`, p, "POST");
  return { id: r.id };
}

/** Remove a Page video, Reel or Story by its id (only ids on our Page can be deleted with the Page token). */
export async function fbDelete(id: string) {
  if (!/^\d{5,25}(_\d{5,25})?$/.test(id)) throw new Error("Bad id");
  const pt = await pageToken();
  const q = new URLSearchParams({ access_token: pt });
  const r = await fetch(`${G}/${id}?${q}`, { method: "DELETE", cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message || `Meta error ${r.status}`);
  return { deleted: j.success !== false };
}

/** The Page's current Stories (post ids, for checking and removing). */
export async function fbStories() {
  const pt = await pageToken();
  const r = await call<{ data?: { post_id?: string; media_id?: string; status?: string; creation_time?: string; url?: string }[] }>(pt, `${PAGE_ID()}/stories`);
  return r.data ?? [];
}

/** A photo Story on the Page (the picture is uploaded unpublished, then shared as a Story). */
export async function fbPhotoStory(url: string) {
  if (!OURS.test(url)) throw new Error("Only pictures from superyoulb.com can be posted");
  const pt = await pageToken();
  const photo = await call<{ id: string }>(pt, `${PAGE_ID()}/photos`, { url, published: "false" }, "POST");
  const r = await call<{ post_id?: string; id?: string }>(pt, `${PAGE_ID()}/photo_stories`, { photo_id: photo.id }, "POST");
  return { id: r.post_id ?? r.id ?? photo.id };
}

/** Change the text of one of the Page's posts (the pictures stay). */
export async function fbEditMessage(id: string, text: string) {
  if (!/^\d{5,25}(_\d{5,25})?$/.test(id)) throw new Error("Bad id");
  const pt = await pageToken();
  await call(pt, id, { message: text.slice(0, 5000) }, "POST");
  return { ok: true };
}
