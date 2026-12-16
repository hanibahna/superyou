import "server-only";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { exerciseAnim, howToAnim, PLAN_KIND_LABEL, type Plan } from "@/lib/plan-types";
import { siteUrl } from "@/lib/site-url";

// Saved routines (workout + supplements, skin routine, SuperScan): opened by a private link, sent by email or
// WhatsApp, downloaded as a tracking workbook. Kept 400 days. No photos, no health details beyond the plan itself.

const item = z.object({
  name: z.string().trim().min(1).max(120),
  detail: z.string().trim().max(300).optional(),
  when: z.string().trim().max(80).optional(),
  anim: z.string().max(30).optional(),
  product: z.object({ name: z.string().max(200), brand: z.string().max(80), slug: z.string().max(200) }).optional(),
  optional: z.boolean().optional(),
});
export const planSchema = z.object({
  kind: z.enum(["workout", "skin", "scan"]),
  title: z.string().trim().min(1).max(120),
  intro: z.string().trim().max(600).optional(),
  sections: z.array(z.object({ title: z.string().trim().max(80), tag: z.string().max(40).optional(), note: z.string().max(300).optional(), items: z.array(item).max(14) })).min(1).max(12),
  source: z.string().max(200).regex(/^\//).optional(),
});

export type SavedPlan = Plan & { id: string; createdAt: string };
const K = (id: string) => `plan:${id}`;

export async function savePlan(p: Plan): Promise<SavedPlan> {
  const id = randomBytes(8).toString("base64url");
  // Fill in animations the sender didn't set (the app sends plain steps): exercises move, products show how to use.
  const sections = p.sections.map((sec) => ({ ...sec, items: sec.items.map((i) => ({ ...i, anim: i.anim ?? (p.kind === "workout" && !/supplement/i.test(sec.title) ? exerciseAnim(i.name) : howToAnim(i.name)) })) }));
  const s: SavedPlan = { ...p, sections, id, createdAt: new Date().toISOString() };
  await db.cmd(["SET", K(id), JSON.stringify(s), "EX", String(400 * 86400)]);
  return s;
}

export async function getPlan(id: string): Promise<SavedPlan | null> {
  if (!/^[\w-]{6,20}$/.test(id)) return null;
  const raw = await db.cmd<string | null>(["GET", K(id)]);
  return raw ? (JSON.parse(raw) as SavedPlan) : null;
}

export const planLink = (id: string) => `${siteUrl()}/plans/${id}/`;
export const workbookLink = (id: string) => `${siteUrl()}/api/plans/${id}/workbook/`;

/** The plan as plain text (email body, WhatsApp). */
export function planText(p: Plan): string {
  return p.sections.map((s) => [`${s.title}${s.tag ? ` (${s.tag})` : ""}`, ...s.items.map((i) => `• ${i.name}${i.detail ? `: ${i.detail}` : ""}${i.when ? ` (${i.when})` : ""}${i.product ? ` · ${i.product.brand} ${i.product.name}` : ""}${i.optional ? " (optional)" : ""}`)].join("\n")).join("\n\n");
}

export const planLabel = (p: Plan) => PLAN_KIND_LABEL[p.kind];
