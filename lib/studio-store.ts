import "server-only";

import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import type { PostInput, StudioPost } from "@/lib/studio";

const KEY = "studio:posts";

export async function listPosts(): Promise<StudioPost[]> {
  const raw = await db.cmd<string[] | Record<string, string> | null>(["HGETALL", KEY]).catch(() => null);
  const vals: string[] = Array.isArray(raw) ? raw.filter((_, i) => i % 2 === 1) : Object.values(raw ?? {});
  return vals.map((v) => JSON.parse(v) as StudioPost).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getPost(id: string): Promise<StudioPost | null> {
  if (!/^[a-z0-9]{6,24}$/.test(id)) return null;
  const raw = await db.cmd<string | null>(["HGET", KEY, id]).catch(() => null);
  return raw ? (JSON.parse(raw) as StudioPost) : null;
}

export async function savePost(input: PostInput): Promise<StudioPost> {
  const old = input.id ? await getPost(input.id) : null;
  const p: StudioPost = {
    id: old?.id ?? randomBytes(8).toString("hex"),
    name: input.name, format: input.format, theme: input.theme, slides: input.slides, caption: input.caption, ...(input.ar ? { ar: input.ar } : {}),
    version: (old?.version ?? 0) + 1, updatedAt: new Date().toISOString(), published: old?.published ?? {},
  };
  await db.cmd(["HSET", KEY, p.id, JSON.stringify(p)]);
  return p;
}

export async function setPublished(id: string, patch: Partial<StudioPost["published"]>) {
  const p = await getPost(id);
  if (!p) return null;
  const next = { ...p, published: { ...p.published, ...patch } };
  await db.cmd(["HSET", KEY, id, JSON.stringify(next)]);
  return next;
}

export async function deletePost(id: string) {
  await db.cmd(["HDEL", KEY, id]);
}
