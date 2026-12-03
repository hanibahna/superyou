import "server-only";

// Posting to Instagram (@superyoulb) through the Instagram API (Meta app "SuperYou Shop Messages", Instagram login).
// The token comes from IG_ACCESS_TOKEN in Vercel (pasted by the owner). It lasts 60 days, so it is refreshed here
// every few days and the fresh one kept in the database; the env value is only the starting point.
// Only images hosted on our own site can be posted.

import { db } from "@/lib/db";

const API = "https://graph.instagram.com/v21.0";
const KEY = "ig:token";
const REFRESH_AFTER = 7 * 86400_000;

type Stored = { token: string; at: number; from: string };

async function token(): Promise<string | null> {
  const env = process.env.IG_ACCESS_TOKEN?.trim() || "";
  const raw = await db.cmd<string | null>(["GET", KEY]).catch(() => null);
  let s: Stored | null = raw ? JSON.parse(raw) : null;
  // A newly pasted env token replaces the stored one.
  if (env && (!s || s.from !== env.slice(-12))) s = { token: env, at: Date.now(), from: env.slice(-12) };
  if (!s) return null;
  if (Date.now() - s.at > REFRESH_AFTER) {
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
  const r = await fetch(method === "GET" ? `${API}/${path}?${q}` : `${API}/${path}`, { method, cache: "no-store", ...(method === "POST" ? { body: q } : {}) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(j.error?.message || `Instagram error ${r.status}`);
  return j;
}

export async function igAccount() {
  if (!process.env.IG_ACCESS_TOKEN && !(await db.cmd<string | null>(["GET", KEY]).catch(() => null))) return null;
  return call<{ user_id: string; username: string }>("me", { fields: "user_id,username" });
}

const OURS = /^https:\/\/(www\.)?superyoulb\.com\//;

/** Posts one picture with its caption; returns the post's id and link. */
export async function igPostImage(imageUrl: string, caption: string) {
  if (!OURS.test(imageUrl)) throw new Error("Only pictures from superyoulb.com can be posted");
  const me = await call<{ user_id: string }>("me", { fields: "user_id" });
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
