import "server-only";

import { createHash, randomBytes } from "node:crypto";
import type { z } from "zod";
import { db } from "@/lib/db";
import { can, type Area, type Role } from "@/lib/roles";

// Admin AI assistant: the admin types a request; Claude reads the relevant settings and proposes
// changes (what it understood, steps, and each change old → new). Nothing is saved until the admin
// presses Proceed. Every applied change keeps a snapshot; the last 3 can be undone (newest first).

type DocDef = {
  key: string;
  title: string;
  area: Area;
  pages: string[]; // admin page segments where this document is edited
  about: string;
  locked?: string[]; // top-level keys the assistant may not change
  get: () => Promise<unknown>;
  save: (v: never) => Promise<unknown>;
  schema: () => Promise<z.ZodTypeAny>;
};

const site = () => import("@/lib/site-store");
const siteTypes = () => import("@/lib/site");

export const DOCS: DocDef[] = [
  { key: "settings", title: "Settings", area: "settings", pages: ["settings", "navigation"], about: "Store contacts, announcement bar, delivery fee and free-delivery threshold, delivery zones, SEO, trust points, pages, checkout minimum, menus (menu, footerMenu).", locked: ["payments"],
    get: async () => (await site()).getSettings(), save: async (v) => (await site()).saveSettings(v), schema: async () => (await siteTypes()).settingsSchema },
  { key: "growth", title: "Growth & loyalty", area: "marketing", pages: ["growth", "superprice", "club", "subscriptions", "app"], about: "SuperYou Club (points, tiers, birthday, early access), gamification (badges, double points week), referrals, subscribe & save, SuperPrice price guarantee, popups, reviews, app offers, bulk/wholesale.",
    get: async () => (await import("@/lib/growth-store")).getGrowth(), save: async (v) => (await import("@/lib/growth-store")).saveGrowth(v), schema: async () => (await import("@/lib/growth")).growthSchema },
  { key: "promotions", title: "Discounts & codes", area: "marketing", pages: ["promotions"], about: "Automatic sales and discount codes: percent or amount, scope, dates, minimum basket.",
    get: async () => (await site()).getPromotions(), save: async (v) => (await site()).savePromotions(v), schema: async () => (await siteTypes()).promotionsSchema },
  { key: "landing", title: "Homepage & main panel", area: "store", pages: ["homepage", "main-panel", "sections"], about: "Homepage sections and the main panel at the top of the home page (saved panels, which is live, words, button, product slider).",
    get: async () => (await site()).getLanding(), save: async (v) => (await site()).saveLanding(v), schema: async () => (await siteTypes()).landingSchema },
  { key: "layout", title: "Layout & look", area: "store", pages: ["appearance", "layout"], about: "Layout options of the shop (fonts, card style, header, spacing).",
    get: async () => (await site()).getLayout(), save: async (v) => (await site()).saveLayout(v), schema: async () => (await import("@/lib/layouts")).layoutSchema },
  { key: "search", title: "Search & filters", area: "store", pages: ["search"], about: "Search box behaviour, popular searches, filters.",
    get: async () => (await site()).getSearchSettings(), save: async (v) => (await site()).saveSearchSettings(v), schema: async () => (await siteTypes()).searchSettingsSchema },
  { key: "videos", title: "Video library", area: "marketing", pages: ["videos"], about: "Videos and where they show.",
    get: async () => (await site()).getVideoLibrary(), save: async (v) => (await site()).saveVideoLibrary(v), schema: async () => (await siteTypes()).videoLibrarySchema },
  { key: "routine", title: "Routine finder", area: "marketing", pages: ["routine"], about: "Routine finder questions and steps.",
    get: async () => (await site()).getRoutine(), save: async (v) => (await site()).saveRoutine(v), schema: async () => (await import("@/lib/routine")).routineSchema },
  { key: "services", title: "Services & events", area: "marketing", pages: ["services"], about: "In-store services, bookings and events.",
    get: async () => (await site()).getServices(), save: async (v) => (await site()).saveServices(v), schema: async () => (await import("@/lib/services")).servicesSchema },
  { key: "collections", title: "Collections", area: "catalog", pages: ["collections"], about: "Product collections used by menus and pages.",
    get: async () => (await site()).getCollections(), save: async (v) => (await site()).saveCollections(v), schema: async () => (await siteTypes()).collectionsSchema },
  { key: "visibility", title: "Catalog visibility", area: "catalog", pages: ["visibility"], about: "Hidden sources, brands, categories and product lines (\"Brand: words\").",
    get: async () => (await site()).getVisibility(), save: async (v) => (await site()).saveVisibility(v), schema: async () => visibilitySchema() },
  { key: "labels", title: "Product labels", area: "catalog", pages: ["labels"], about: "Stickers on product photos (corner, words or discount -{pct}%, colours, which products, dates).",
    get: async () => (await site()).getLabels(), save: async (v) => (await site()).saveLabels(v), schema: async () => (await import("@/lib/labels")).labelsSchema },
  { key: "margins", title: "Margins", area: "settings", pages: ["margins", "pricing"], about: "Minimum margin floor % (floorPct), per-brand floors (brandFloors, lowercase brand → %), per-brand subscribe & save % (subPct).", locked: ["neoRates", "estimated"],
    get: async () => (await import("@/lib/margins")).getMargins(), save: async (v) => (await import("@/lib/margins")).saveMargins(v), schema: async () => marginsSchema() },
  { key: "chat", title: "Website chat", area: "marketing", pages: ["whatsapp"], about: "Website chat on WhatsApp: mode (button, popup, live), greeting, hours, quick choices, team numbers.",
    get: async () => (await import("@/lib/wa-chat")).getChatConfig(), save: async (v) => (await import("@/lib/wa-chat")).saveChatConfig(v), schema: async () => (await import("@/lib/wa-chat-config")).chatConfigSchema },
];

async function visibilitySchema() {
  const { z } = await import("zod");
  return z.object({ hiddenSources: z.array(z.string().max(100)).max(50), hiddenBrands: z.array(z.string().max(100)).max(5000), hiddenCategories: z.array(z.string().max(60)).max(100), hiddenLines: z.array(z.string().max(160)).max(500) });
}
async function marginsSchema() {
  const { z } = await import("zod");
  return z.object({ floorPct: z.number().min(0).max(90), brandFloors: z.record(z.string().max(120), z.number().min(0).max(90)), neoRates: z.record(z.string().max(120), z.number().min(0).max(90).nullable()), subPct: z.record(z.string().max(120), z.number().min(0).max(50)).default({}), estimated: z.array(z.string().max(120)).max(2000).optional() }).passthrough();
}

export type Change = { doc: string; path: (string | number)[]; value: unknown; label?: string };
export type ShownChange = { doc: string; docTitle: string; label: string; from: string; to: string };
export type Plan = { understood: string; steps: string[]; changes: ShownChange[]; question?: string; planId?: string; answer?: string };

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v ?? null));
const hash = (v: unknown) => createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 12);
const getAt = (o: unknown, path: (string | number)[]) => path.reduce<unknown>((x, k) => (x == null ? undefined : (x as Record<string | number, unknown>)[k]), o);
function setAt(o: Record<string, unknown>, path: (string | number)[], value: unknown) {
  if (!path.length) throw new Error("Empty path");
  let x: Record<string | number, unknown> = o;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i];
    if (x[k] == null || typeof x[k] !== "object") x[k] = typeof path[i + 1] === "number" ? [] : {};
    x = x[k] as Record<string | number, unknown>;
  }
  const last = path[path.length - 1];
  if (value === "__delete__") Array.isArray(x) && typeof last === "number" ? x.splice(last, 1) : delete x[last];
  else x[last] = value;
}
const show = (v: unknown) => (v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v)).slice(0, 400);

export const docsFor = (role: Role) => DOCS.filter((d) => can(role, d.area));

/** Apply changes to fresh copies of the documents and check each against its schema. */
export async function applyToCopies(role: Role, changes: Change[]) {
  const allowed = new Map(docsFor(role).map((d) => [d.key, d]));
  const before = new Map<string, unknown>();
  const after = new Map<string, Record<string, unknown>>();
  const shown: ShownChange[] = [];
  for (const c of changes) {
    const d = allowed.get(c.doc);
    if (!d) throw new Error(`"${c.doc}" can't be changed here (unknown, or not allowed for your role).`);
    if (!Array.isArray(c.path) || !c.path.length) throw new Error(`A change to ${d.title} has no path.`);
    if (d.locked?.includes(String(c.path[0]))) throw new Error(`${d.title} › ${c.path[0]} can only be changed by hand in the admin.`);
    if (!before.has(d.key)) { const cur = await d.get(); before.set(d.key, cur); after.set(d.key, clone(cur) as Record<string, unknown>); }
    const doc = after.get(d.key)!;
    shown.push({ doc: d.key, docTitle: d.title, label: c.label || c.path.join(" › "), from: show(getAt(doc, c.path)), to: c.value === "__delete__" ? "(removed)" : show(c.value) });
    setAt(doc, c.path, c.value);
  }
  for (const [key, doc] of after) {
    const d = allowed.get(key)!;
    const r = (await d.schema()).safeParse(doc);
    if (!r.success) { const i = r.error.issues[0]; throw new Error(`${d.title}: ${i.path.join(" › ")}: ${i.message}`); }
    after.set(key, r.data as Record<string, unknown>);
  }
  return { before, after, shown };
}

// ── Planning with Claude ───────────────────────────────

/** A document as the assistant first sees it: whole when small; for big ones, the small parts in full
 *  and only the size of the big parts (it reads those with read_doc + part when it needs them). */
function outline(v: unknown, max = 12000) {
  const full = JSON.stringify(v);
  if (full.length <= max || !v || typeof v !== "object" || Array.isArray(v)) return full;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    const j = JSON.stringify(x) ?? "";
    out[k] = j.length <= 1500 ? x : `[${j.length} characters: read_doc with part "${k}"]`;
  }
  return JSON.stringify(out);
}

const RULES = `Shop rules you must keep:
- Prices are in USD. Never go below the minimum margin floor; never write "lowest price" (use "we match the price or cheaper").
- Never name the shop's suppliers (NeoVitale, Skin Society, NexusCare) to customers; no medical claims in customer-facing text.
- Payments and staff/security settings are off limits.
- Change only what was asked. If the request is unclear or could mean several things, ask one short question instead of guessing.
- Answer in the language the admin wrote in.`;

type Msg = { role: "user" | "assistant"; content: unknown };

export async function plan(input: { message: string; path: string; scope: "page" | "all"; role: Role; history?: { role: "user" | "assistant"; text: string }[] }): Promise<Plan & { pending?: Change[] }> {
  const key = await (await import("@/lib/extras")).anthropicKey();
  if (!key) throw new Error("No Claude API key is set (Admin → Extras).");
  const seg = input.path.replace(/^\/admin\/?/, "").split("/")[0] ?? "";
  const mine = docsFor(input.role);
  const onPage = mine.filter((d) => d.pages.includes(seg));
  const focus = input.scope === "page" && onPage.length ? onPage : [];
  const preload = await Promise.all(focus.map(async (d) => `<document key="${d.key}" title="${d.title}">\n${outline(await d.get())}\n</document>`));
  const system = `You are the SuperYou admin assistant (an online beauty and parapharmacy shop in Lebanon). You change the shop's admin settings for the admin, but you never save anything yourself: you propose changes with the propose tool, the admin reviews them and presses Proceed.

Documents you may change (key: what it holds):
${mine.map((d) => `- ${d.key} (${d.title}): ${d.about}${d.locked ? ` Off limits: ${d.locked.join(", ")}.` : ""}`).join("\n")}

${focus.length ? `The admin is on the "${seg}" page; its documents are below. Other documents can be read with read_doc.\n${preload.join("\n")}` : `The admin is on "${seg || "dashboard"}". Read the documents you need with read_doc before proposing.`}

How to propose: each change sets the value at a JSON path in a document (path = list of keys and array indexes, e.g. ["delivery","freeThreshold"] or ["rules",2,"text"]). To add an item to an array, set the index equal to its current length. To remove an array item use the value "__delete__" (remove from the end first if several). Give each change a short human label (e.g. "Free delivery from"). Steps = what will happen, in plain words, for the admin. Understood = one or two sentences restating the request. If you need to ask something, use propose with no changes and put the question in "question". For a pure question about the settings, answer in "answer" with no changes. Always finish with the propose tool.

${RULES}`;
  const tools = [
    { name: "read_doc", description: "Read the current JSON of a settings document, or of one top-level part of it (part = top-level key) for big documents.", input_schema: { type: "object", properties: { key: { type: "string", enum: mine.map((d) => d.key) }, part: { type: "string" } }, required: ["key"] } },
    {
      name: "propose", description: "Propose the changes (nothing is saved until the admin proceeds), or ask a question, or answer.",
      input_schema: { type: "object", properties: {
        understood: { type: "string" }, steps: { type: "array", items: { type: "string" } },
        changes: { type: "array", items: { type: "object", properties: { doc: { type: "string" }, path: { type: "array", items: { type: ["string", "integer"] } }, value: {}, label: { type: "string" } }, required: ["doc", "path", "value", "label"] } },
        question: { type: "string" }, answer: { type: "string" },
      }, required: ["understood", "steps", "changes"] },
    },
  ];
  const messages: Msg[] = [...(input.history ?? []).slice(-8).map((h) => ({ role: h.role, content: h.text })), { role: "user", content: input.message }];
  for (let turn = 0; turn < 8; turn++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: process.env.ANTHROPIC_ADMIN_MODEL || "claude-sonnet-5-5", max_tokens: 4000, system, tools, messages }),
      signal: AbortSignal.timeout(90_000),
    });
    const j = (await r.json().catch(() => ({}))) as { content?: { type: string; id?: string; name?: string; input?: Record<string, unknown>; text?: string }[]; error?: { message?: string } };
    if (!r.ok) throw new Error(j.error?.message || `Claude error ${r.status}`);
    const calls = (j.content ?? []).filter((c) => c.type === "tool_use");
    if (!calls.length) {
      // Plain words instead of the propose tool: show them as an answer.
      const words = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n").trim();
      if (words) return { understood: "", steps: [], changes: [], answer: words };
      throw new Error("The assistant didn't answer. Please try again.");
    }
    messages.push({ role: "assistant", content: j.content });
    const results: unknown[] = [];
    for (const c of calls) {
      if (c.name === "read_doc") {
        const d = mine.find((x) => x.key === c.input?.key);
        const part = typeof c.input?.part === "string" ? c.input.part : "";
        const doc = d ? await d.get() : null;
        const content = !d ? "Unknown document" : part ? JSON.stringify((doc as Record<string, unknown>)?.[part] ?? null) : outline(doc, 40000);
        results.push({ type: "tool_result", tool_use_id: c.id, content, ...(d ? {} : { is_error: true }) });
        continue;
      }
      const p = c.input as { understood?: string; steps?: string[]; changes?: Change[]; question?: string; answer?: string };
      const changes = (p.changes ?? []).filter((x) => x && x.doc && Array.isArray(x.path));
      if (!changes.length) return { understood: p.understood ?? "", steps: p.steps ?? [], changes: [], question: p.question, answer: p.answer };
      try {
        const { shown } = await applyToCopies(input.role, changes);
        return { understood: p.understood ?? "", steps: p.steps ?? [], changes: shown, question: p.question, pending: changes };
      } catch (e) {
        results.push({ type: "tool_result", tool_use_id: c.id, is_error: true, content: `Not valid, nothing proposed: ${(e as Error).message}. Fix the changes and propose again.` });
      }
    }
    messages.push({ role: "user", content: results });
  }
  throw new Error("The assistant couldn't build valid changes. Try saying it differently.");
}

// ── Plans, apply and undo ──────────────────────────────

const PLAN = (id: string) => `ai:plan:${id}`;
const UNDO = "ai:undo";
type UndoEntry = { id: string; at: string; who: string; summary: string; before: Record<string, unknown>; after: Record<string, string> };

export async function storePlan(who: string, summary: string, changes: Change[]) {
  const id = randomBytes(8).toString("hex");
  await db.cmd(["SET", PLAN(id), JSON.stringify({ who, summary, changes }), "EX", 3600]);
  return id;
}

export async function applyPlan(id: string, who: string, role: Role) {
  const raw = await db.cmd<string | null>(["GET", PLAN(id)]);
  if (!raw) throw new Error("This proposal expired. Ask again.");
  const p = JSON.parse(raw) as { who: string; summary: string; changes: Change[] };
  const { before, after } = await applyToCopies(role, p.changes);
  const defs = new Map(DOCS.map((d) => [d.key, d]));
  for (const [key, doc] of after) await defs.get(key)!.save(doc as never);
  // Fingerprint what is stored now, to warn before an undo would also wipe later hand edits.
  const saved: Record<string, string> = {};
  for (const key of after.keys()) saved[key] = hash(await defs.get(key)!.get());
  const entry: UndoEntry = { id, at: new Date().toISOString(), who, summary: p.summary, before: Object.fromEntries(before), after: saved };
  await db.pipeline([["LPUSH", UNDO, JSON.stringify(entry)], ["LTRIM", UNDO, 0, 2], ["DEL", PLAN(id)]]);
  return { docs: [...after.keys()].map((k) => defs.get(k)!.title) };
}

export async function undoList() {
  const rows = (await db.cmd<string[] | null>(["LRANGE", UNDO, 0, 2])) ?? [];
  return rows.map((r) => { const e = JSON.parse(r) as UndoEntry; return { id: e.id, at: e.at, who: e.who, summary: e.summary, docs: Object.keys(e.before).map((k) => DOCS.find((d) => d.key === k)?.title ?? k) }; });
}

/** Undo the newest AI change (call again for the one before, up to 3). Warns when the settings were edited since. */
export async function undoLast(role: Role, force = false) {
  const top = await db.cmd<string | null>(["LINDEX", UNDO, 0]);
  if (!top) throw new Error("Nothing to undo.");
  const e = JSON.parse(top) as UndoEntry;
  const defs = new Map(docsFor(role).map((d) => [d.key, d]));
  for (const k of Object.keys(e.before)) if (!defs.has(k)) throw new Error("Your role can't undo this change.");
  if (!force) {
    const edited: string[] = [];
    for (const [k, h] of Object.entries(e.after)) if (hash(await defs.get(k)!.get()) !== h) edited.push(defs.get(k)!.title);
    if (edited.length) return { needsConfirm: true, edited };
  }
  for (const [k, v] of Object.entries(e.before)) await defs.get(k)!.save(v as never);
  await db.cmd(["LPOP", UNDO]);
  return { undone: e.summary };
}
