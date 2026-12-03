import "server-only";

// Live website chat relayed through WhatsApp. A shopper writes on the site → the message goes to the
// team's WhatsApp from the shop number → a team member swipes-to-reply (or starts with #CODE) → the
// reply appears in the shopper's chat window. The admin can also answer from Admin → WhatsApp.

import { db } from "@/lib/db";
import { normPhone } from "@/lib/wa";
import { getContact, provider, sendTemplate, sendText, upsertContact } from "@/lib/whatsapp";
import { newTeamWa, noTeamWa } from "@/lib/shop-number";
import { defaultChatConfig, type ChatConfig, type ChatMedia, type ChatMeta, type ChatMsg } from "@/lib/wa-chat-config";

const DAY = 86400;
const KEEP = 30 * DAY; // chats are kept for 30 days
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const AWAY_AFTER = 60; // seconds without a poll from the page = the shopper has left
const STOPSTART = /^\s*(stop|unsubscribe|cancel|stop all|start|subscribe|unstop|offers|إلغاء|الغاء|توقف|اشتراك|اشترك|عروض|ابدأ|arrêt|arreter)\s*$/i;

export async function getChatConfig(): Promise<ChatConfig> {
  const raw = await db.cmd<string | null>(["GET", "chat:config"]).catch(() => null);
  const v = raw ? (JSON.parse(raw) as Partial<ChatConfig>) : {};
  const c = { ...defaultChatConfig, ...v };
  // Buttons open the contact WhatsApp; the old team number in saved settings becomes the new one.
  return { ...c, number: noTeamWa(c.number), team: (c.team ?? []).map(newTeamWa) };
}
export const saveChatConfig = (c: ChatConfig) => db.cmd(["SET", "chat:config", JSON.stringify(c)]);

/** Live chat needs a connected WhatsApp number to relay through. */
export const liveReady = () => provider() === "meta" || provider() === "360dialog";

export const validSid = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9]{20,40}$/.test(s);

async function getMeta(sid: string): Promise<ChatMeta | null> {
  const raw = await db.cmd<string | null>(["HGET", "chat:meta", sid]);
  return raw ? (JSON.parse(raw) as ChatMeta) : null;
}
async function putMeta(m: ChatMeta) {
  await db.pipeline([["HSET", "chat:meta", m.sid, JSON.stringify(m)], ["ZADD", "chat:idx", Date.parse(m.lastAt), m.sid]]);
}

export async function getMessages(sid: string, after = 0): Promise<ChatMsg[]> {
  const rows = (await db.cmd<string[]>(["LRANGE", `chat:s:${sid}`, Math.max(0, after), -1])) ?? [];
  return rows.map((r) => JSON.parse(r) as ChatMsg);
}

/** Adds a message; returns its position in the chat. */
async function push(sid: string, msg: ChatMsg): Promise<number> {
  const [len] = await db.pipeline([["RPUSH", `chat:s:${sid}`, JSON.stringify(msg)], ["EXPIRE", `chat:s:${sid}`, KEEP]]);
  return Number(len) - 1;
}

/** Ticks on the shopper's messages: position → how far it got (sent, delivered to the team's phone, read). */
export async function getTicks(sid: string): Promise<Record<number, string>> {
  const rows = (await db.cmd<string[]>(["LRANGE", `chat:s:${sid}`, 0, -1])) ?? [];
  const out: Record<number, string> = {};
  rows.forEach((r, i) => { const m = JSON.parse(r) as ChatMsg; if (m.from === "you" && m.st) out[i] = m.st; });
  return out;
}

const RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3 };
async function setTick(sid: string, idx: number | undefined, st: NonNullable<ChatMsg["st"]>) {
  if (idx === undefined || idx < 0) return;
  const key = `chat:s:${sid}`;
  const raw = await db.cmd<string | null>(["LINDEX", key, idx]).catch(() => null);
  if (!raw) return;
  const m = JSON.parse(raw) as ChatMsg;
  // Never go backwards (a late "sent" after "read"), except a queued message that finally went out.
  // A "sent" that WhatsApp then refuses goes back to waiting (queued); delivered/read never go back.
  if (m.st && RANK[m.st] >= RANK[st] && !(m.st === "queued" && st !== "queued") && !(m.st === "sent" && st === "queued")) return;
  await db.cmd(["LSET", key, idx, JSON.stringify({ ...m, st })]).catch(() => null);
}

/** A WhatsApp status for a message the chat sent to the team: update the ticks. */
export async function chatStatus(messageId: string, status: string) {
  if (!["sent", "delivered", "read"].includes(status)) return;
  const raw = await db.cmd<string | null>(["GET", `chat:wamid:${messageId}`]).catch(() => null);
  if (!raw) return;
  const r = JSON.parse(raw) as { sid: string; idx?: number; visitor?: boolean };
  if (!r.visitor) await setTick(r.sid, r.idx, status as "sent" | "delivered" | "read");
}

async function newCode(sid: string): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
    const ok = await db.cmd<string | null>(["SET", `chat:code:${code}`, sid, "NX", "EX", KEEP]);
    if (ok) return code;
  }
  return sid.slice(0, 6).toUpperCase();
}

/** Is the shop open now (Beirut time)? */
export function shopOpen(cfg: ChatConfig, at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, x.value]));
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  const now = Number(p.hour) * 60 + Number(p.minute);
  const mins = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  const from = mins(cfg.openFrom), to = mins(cfg.openTo);
  if (to > from) return cfg.openDays.includes(day) && now >= from && now < to;
  // Open past midnight: before closing time counts as the previous day.
  return (cfg.openDays.includes(day) && now >= from) || (cfg.openDays.includes((day + 6) % 7) && now < to);
}

/** The rep name for this chat: given once, in turn from the list, and kept for the whole chat. */
async function repFor(sid: string, cfg: ChatConfig) {
  const names = cfg.reps.filter(Boolean);
  if (!names.length) return "";
  const had = await db.cmd<string | null>(["GET", `chat:rep:${sid}`]).catch(() => null);
  if (had && names.includes(had)) return had;
  const n = (await db.cmd<number>(["INCR", "chat:rep:turn"]).catch(() => 1)) ?? 1;
  const name = names[(Number(n) - 1) % names.length];
  await db.cmd(["SET", `chat:rep:${sid}`, name, "EX", KEEP]).catch(() => null);
  return name;
}
const repOf = (sid: string) => db.cmd<string | null>(["GET", `chat:rep:${sid}`]).catch(() => null);

/** Instant reply to a new website message (once per 6 hours per chat, and not while the team is mid-conversation). */
async function autoReply(m: ChatMeta, before: { lastFrom?: string; lastAt?: string }) {
  const cfg = await getChatConfig();
  if (!cfg.autoReply) return "";
  if (before.lastFrom === "team" && before.lastAt && Date.now() - Date.parse(before.lastAt) < 30 * 60_000) return "";
  const fresh = await db.cmd<string | null>(["SET", `chat:auto:${m.sid}`, "1", "NX", "EX", 6 * 3600]).catch(() => null);
  if (!fresh) return "";
  const rep = await repFor(m.sid, cfg);
  const first = (m.name || "").trim().split(/\s+/)[0] ?? "";
  const tpl = shopOpen(cfg) ? cfg.autoText : cfg.autoAfterText;
  const text = tpl
    .replace(/\s*\{customer\}/g, first ? ` ${first}` : "")
    .replace(/\{rep\}/g, rep || "One of our team")
    .trim();
  if (!text) return "";
  // Shown in the chat only: it doesn't count as an answer, so the team is still told and "Waiting" stays on.
  await push(m.sid, { from: "team", text, at: new Date().toISOString(), by: rep || undefined, auto: true });
  return rep;
}

/** A shopper's message from the website. */
export async function visitorMessage(sid: string, input: { name: string; phone: string; consent?: boolean; text: string; page: string }) {
  const now = new Date().toISOString();
  const text = input.text.trim().slice(0, 1500);
  let m = await getMeta(sid);
  if (!m) {
    m = { sid, code: await newCode(sid), name: "", phone: "", page: "", startedAt: now, lastAt: now, lastFrom: "you", lastText: "", count: 0, notify: "none" };
  }
  if (input.name.trim()) m.name = input.name.trim().slice(0, 60);
  const phone = normPhone(input.phone);
  if (phone) {
    m.phone = phone;
    // The shopper's WhatsApp replies land back in this chat.
    await db.cmd(["SET", `chat:phone:${phone}`, sid, "EX", 7 * DAY]);
    // WhatsApp contacts list (Admin → WhatsApp → Contacts): name and number; offers only with the ticked consent.
    await upsertContact({ phone, name: input.name.trim().slice(0, 60) || undefined, source: "website chat", updates: true, ...(input.consent ? { offers: true } : {}) }).catch((e) => console.error("[chat contact]", e));
  }
  if (input.page) m.page = input.page.slice(0, 200);
  const before = { lastFrom: m.count ? m.lastFrom : undefined, lastAt: m.count ? m.lastAt : undefined };
  Object.assign(m, { lastAt: now, lastFrom: "you", lastText: text.slice(0, 160), count: m.count + 1, waActive: false });
  const idx = await push(sid, { from: "you", text, at: now });
  await putMeta(m);
  const rep = await autoReply(m, before).catch((e) => { console.error("[chat auto-reply]", e); return ""; });
  await notifyTeam(m, text, false, idx, rep);
  return m;
}

/** The page polls while open; no poll for a minute means the shopper has left. */
export const markSeen = (sid: string) => db.cmd(["SET", `chat:seen:${sid}`, "1", "EX", AWAY_AFTER]).catch(() => null);
const onPage = async (sid: string) => !!(await db.cmd<string | null>(["GET", `chat:seen:${sid}`]).catch(() => null));

/** Tell every team number about the new message. Falls back to the approved template when free text is refused. */
async function notifyTeam(m: ChatMeta, text: string, viaWa = false, idx?: number, autoRep?: string) {
  const cfg = await getChatConfig();
  if (!cfg.team.length) {
    Object.assign(m, { notify: "none", notifyError: "No team number set in Admin → WhatsApp → Website chat" });
    return putMeta(m);
  }
  const who = [m.name || "Visitor", m.phone && `+${m.phone}`].filter(Boolean).join(" · ");
  const direct = m.phone && m.count <= 1 ? `\n\n📱 Or chat with them directly from your WhatsApp: ${shopperLink(m)}` : "";
  const rep = autoRep ? `\n\n🤖 Auto-reply sent: the shopper was told *${autoRep}* will answer. Your replies show as ${autoRep}.` : "";
  const body = `💬 Website chat #${m.code} · ${who}${viaWa ? " (replied on WhatsApp)" : ""}\n\n${text}${rep}\n\n↩️ Swipe right on this message to reply, or start your message with #${m.code}${direct}`;
  let ok = false;
  let lastErr = "";
  for (const to of cfg.team) {
    const r = await sendText(to, body, "chat");
    console.log(`[chat] #${m.code} → team …${to.slice(-4)}: ${r.id ? "accepted by WhatsApp" : `refused (${r.error})`}`);
    if (r.id) {
      ok = true;
      await db.cmd(["SET", `chat:wamid:${r.id}`, JSON.stringify({ sid: m.sid, to, text, idx }), "EX", 7 * DAY]);
      await setTick(m.sid, idx, "sent");
    } else {
      lastErr = r.error ?? "";
      if (await viaTemplate(cfg, to, m, text, idx)) ok = true;
      else await queueForTeam(to, m.sid, text, idx);
    }
  }
  Object.assign(m, { notify: ok ? "sent" : "failed", notifyError: ok ? undefined : lastErr || "Could not reach the team" });
  await putMeta(m);
}

async function viaTemplate(cfg: ChatConfig, to: string, m: ChatMeta, text: string, idx?: number): Promise<boolean> {
  if (!cfg.template) return false;
  // Template values can't hold line breaks, tabs or long runs of spaces.
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const r = await sendTemplate({ to, template: cfg.template, language: cfg.templateLang, params: [`#${m.code}`, flat(m.name || "Visitor").slice(0, 60), flat(text).slice(0, 500)], kind: "chat", force: true });
  if (r.status !== "sent") return false;
  await db.cmd(["SET", `chat:wamid:${r.id}`, JSON.stringify({ sid: m.sid, to, text, template: true, idx }), "EX", 7 * DAY]);
  return true;
}

/** Meta said a chat message didn't arrive (usually: that team number hasn't written to us in 24 h). */
export async function chatSendFailed(messageId: string, error?: string) {
  const raw = await db.cmd<string | null>(["GET", `chat:wamid:${messageId}`]);
  if (!raw) return;
  const { sid, to, text, template, visitor, idx } = JSON.parse(raw) as { sid: string; to: string; text: string; template?: boolean; visitor?: boolean; idx?: number };
  const m = await getMeta(sid);
  if (!m) return;
  if (visitor) {
    // Free text to the shopper was refused (no WhatsApp message from them in 24 h): use the approved template.
    const ok = !template && (await replyViaTemplate(m, text));
    if (!ok) Object.assign(m, { forward: "failed", forwardError: error || "WhatsApp didn't deliver the reply to the shopper" });
    return putMeta(m);
  }
  const cfg = await getChatConfig();
  const ok = !template && (await viaTemplate(cfg, to, m, text, idx));
  if (!ok) {
    // WhatsApp only lets the shop number write freely to someone who wrote to it in the last 24 hours.
    // Keep it: it goes out the moment that team number writes to the shop number.
    await queueForTeam(to, sid, text, idx);
    Object.assign(m, { notify: "failed", notifyError: error || "Waiting: the team number hasn't written to the shop number in the last 24 hours" });
  }
  await putMeta(m);
}

/** Messages WhatsApp refused for a team number, waiting for that number to open a 24-hour window. */
async function queueForTeam(to: string, sid: string, text: string, idx?: number) {
  const phone = normPhone(to);
  if (!phone) return;
  await db.pipeline([["RPUSH", `chat:queue:${phone}`, JSON.stringify({ sid, text, idx, at: new Date().toISOString() })], ["EXPIRE", `chat:queue:${phone}`, 7 * DAY]]);
  await setTick(sid, idx, "queued");
}

/** The team number just wrote to the shop number (window open): send what was waiting. */
export async function flushTeamQueue(phone: string) {
  const key = `chat:queue:${phone}`;
  const rows = (await db.cmd<string[]>(["LRANGE", key, 0, -1])) ?? [];
  if (!rows.length) return 0;
  await db.cmd(["DEL", key]);
  let sent = 0;
  for (const r of rows) {
    const q = JSON.parse(r) as { sid: string; text: string; idx?: number; at: string };
    const m = await getMeta(q.sid);
    if (!m) continue;
    const who = [m.name || "Visitor", m.phone && `+${m.phone}`].filter(Boolean).join(" · ");
    const when = new Date(q.at).toLocaleString("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
    const res = await sendText(phone, `💬 Website chat #${m.code} · ${who} (sent ${when}, waiting for you)\n\n${q.text}\n\n↩️ Swipe right on this message to reply, or start your message with #${m.code}`, "chat");
    if (res.id) {
      sent++;
      await db.cmd(["SET", `chat:wamid:${res.id}`, JSON.stringify({ sid: q.sid, to: phone, text: q.text, idx: q.idx }), "EX", 7 * DAY]);
      await setTick(q.sid, q.idx, "sent");
      Object.assign(m, { notify: "sent", notifyError: undefined });
      await putMeta(m);
    } else await db.cmd(["RPUSH", key, r]);
  }
  return sent;
}

const MEDIA_LABEL: Record<ChatMedia["kind"], string> = { image: "📷 Photo", sticker: "Sticker", audio: "🎤 Voice note", video: "🎥 Video", document: "📄 File" };

async function teamReplyTo(sid: string, text: string, media?: ChatMedia) {
  const m = await getMeta(sid);
  if (!m) return false;
  const now = new Date().toISOString();
  const body = text.trim().slice(0, 2000);
  if (!body && !media) return false;
  const by = (await repOf(sid)) || undefined;
  await push(sid, { from: "team", text: body, at: now, by, ...(media ? { media } : {}) });
  const label = media ? `${MEDIA_LABEL[media.kind]}${body ? `: ${body}` : ""}` : body;
  Object.assign(m, { lastAt: now, lastFrom: "team", lastText: label.slice(0, 160), count: m.count + 1 });
  // Shopper has left the page: the team carries on from its own WhatsApp (one tap, reply already typed).
  // A photo, sticker or voice note can't travel in a link: the team re-sends it in that WhatsApp chat.
  if (m.phone && !(await onPage(sid))) await handoffToTeam(m, media ? `${body}${body ? "\n\n" : ""}(${MEDIA_LABEL[media.kind]}: please send it again in this chat)` : body);
  await putMeta(m);
  return true;
}

/** The shopper's last message, as a WhatsApp quote ("> " on each line) for the text typed in the link. */
async function lastQuote(sid: string) {
  const msgs = await getMessages(sid).catch(() => [] as ChatMsg[]);
  const last = [...msgs].reverse().find((x) => x.from === "you")?.text.trim() ?? "";
  if (!last) return "";
  const cut = last.length > 300 ? `${last.slice(0, 300)}…` : last;
  return cut.split("\n").map((l) => `> ${l}`).join("\n");
}
const greeting = (m: ChatMeta, quote: string) => {
  const first = (m.name || "").trim().split(" ")[0];
  return `Hi${first ? ` ${first}` : ""}, it's superyoulb.com about your message${quote ? `:\n\n${quote}` : "."}`;
};

/** A wa.me link that opens a chat with the shopper on the team's own WhatsApp, text typed in. */
export const shopperLink = (m: ChatMeta, text?: string) => `https://wa.me/${m.phone}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** The shopper closed the chat box or left the page/browser: if their last message is unanswered, tell the
 *  team to carry on from its own WhatsApp. Once per message. */
export async function shopperLeft(sid: string) {
  await db.cmd(["DEL", `chat:seen:${sid}`]).catch(() => null); // gone: a reply now goes the WhatsApp way too
  const m = await getMeta(sid);
  if (!m?.phone || !m.count || m.lastFrom !== "you" || m.leftFor === m.lastAt) return false;
  const cfg = await getChatConfig();
  const typed = `${greeting(m, await lastQuote(sid))}\n\n`;
  const msg = `🚪 Website chat #${m.code} · ${m.name || "Visitor"} (+${m.phone}) left the website before getting an answer.\n\nTheir last message: ${m.lastText}\n\nContinue on your WhatsApp:\n${shopperLink(m, typed)}`;
  let ok = false;
  for (const to of cfg.team) if ((await sendText(to, msg, "chat")).id) ok = true;
  Object.assign(m, { leftFor: m.lastAt, handoff: true, ...(ok ? { forward: "sent", forwardError: undefined } : { forward: "failed", forwardError: "Couldn't tell the team's WhatsApp that the shopper left" }) });
  await putMeta(m);
  return ok;
}

/** The shopper left: tell the team numbers, with a tap-to-send link from their own WhatsApp. */
async function handoffToTeam(m: ChatMeta, reply: string) {
  const cfg = await getChatConfig();
  const typed = `${greeting(m, await lastQuote(m.sid))}\n\n${reply}`;
  const msg = `↪️ Website chat #${m.code} · ${m.name || "Visitor"} (+${m.phone}) has left the website, so continue on your WhatsApp.\n\nTap to send your reply to them:\n${shopperLink(m, typed)}`;
  let ok = false;
  for (const to of cfg.team) if ((await sendText(to, msg, "chat")).id) ok = true;
  Object.assign(m, ok ? { handoff: true, forward: "sent", forwardError: undefined } : { handoff: true, forward: "failed", forwardError: "Couldn't reach the team's WhatsApp. Use the WhatsApp link in Admin → WhatsApp → Website chat." });
}

async function replyViaTemplate(m: ChatMeta, text: string): Promise<boolean> {
  const cfg = await getChatConfig();
  if (!cfg.replyTemplate) { m.forwardError = "No reply template set in Admin → WhatsApp → Website chat"; return false; }
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const first = flat(m.name || "there").split(" ")[0].slice(0, 40);
  const r = await sendTemplate({ to: m.phone, template: cfg.replyTemplate, language: cfg.templateLang, params: [first, flat(text).slice(0, 900)], kind: "chat", force: true });
  if (r.status !== "sent") { m.forwardError = r.error || "Template not sent"; return false; }
  await db.cmd(["SET", `chat:wamid:${r.id}`, JSON.stringify({ sid: m.sid, to: m.phone, text, template: true, visitor: true }), "EX", 7 * DAY]);
  return true;
}

/** A WhatsApp message from a shopper who started a website chat: it joins that chat. Never swallows START/STOP. */
export async function shopperInbound(from: string, text: string): Promise<boolean> {
  const phone = normPhone(from);
  if (!phone || !text.trim() || STOPSTART.test(text)) return false;
  const sid = await db.cmd<string | null>(["GET", `chat:phone:${phone}`]).catch(() => null);
  if (!sid) return false;
  const m = await getMeta(sid);
  if (!m) return false;
  const now = new Date().toISOString();
  const body = text.trim().slice(0, 1500);
  await push(sid, { from: "you", text: body, at: now, via: "whatsapp" });
  Object.assign(m, { lastAt: now, lastFrom: "you", lastText: body.slice(0, 160), count: m.count + 1, waActive: true });
  await putMeta(m);
  await notifyTeam(m, body, true);
  return true;
}

/** Admin panel reply. */
export const adminReply = (sid: string, text: string) => teamReplyTo(sid, text);

/** A photo, sticker, voice note, video or file from a team number, swiped-reply to a website chat (or with #CODE in the caption). */
export async function teamMedia(from: string, media: ChatMedia, caption: string, contextId?: string): Promise<boolean> {
  const cfg = await getChatConfig();
  const phone = normPhone(from);
  if (!phone || !cfg.team.map((t) => normPhone(t)).includes(phone)) return false;
  await flushTeamQueue(phone).catch((e) => console.error("[chat queue]", e));
  let sid: string | null = null;
  let text = caption;
  if (contextId) {
    const raw = await db.cmd<string | null>(["GET", `chat:wamid:${contextId}`]);
    if (raw) sid = (JSON.parse(raw) as { sid: string }).sid;
  }
  const code = /^\s*#([A-Za-z0-9]{4,6})\b[\s:,-]*/.exec(caption);
  if (!sid && code) {
    sid = await db.cmd<string | null>(["GET", `chat:code:${code[1].toUpperCase()}`]);
    if (sid) text = caption.slice(code[0].length);
  }
  console.log(`[chat] team …${phone.slice(-4)} sent a ${media.kind}: ${sid ? "linked to a chat" : "not linked"}`);
  if (!sid) return false;
  return teamReplyTo(sid, text, media);
}

/** A WhatsApp message from a team number. Returns true when it belonged to a website chat. */
export async function teamInbound(from: string, text: string, contextId?: string): Promise<boolean> {
  const cfg = await getChatConfig();
  const phone = normPhone(from);
  if (!phone || !cfg.team.map((t) => normPhone(t)).includes(phone)) return false;
  // Any message from a team number opens WhatsApp's 24-hour window: deliver what was waiting first.
  const flushed = await flushTeamQueue(phone).catch((e) => (console.error("[chat queue]", e), 0));
  let body = text;
  let sid: string | null = null;
  if (contextId) {
    const raw = await db.cmd<string | null>(["GET", `chat:wamid:${contextId}`]);
    if (raw) sid = (JSON.parse(raw) as { sid: string }).sid;
  }
  const code = /^\s*#([A-Za-z0-9]{4,6})\b[\s:,-]*/.exec(text);
  if (!sid && code) {
    sid = await db.cmd<string | null>(["GET", `chat:code:${code[1].toUpperCase()}`]);
    if (sid) body = text.slice(code[0].length);
  }
  console.log(`[chat] team …${phone.slice(-4)} wrote: ${sid ? "linked to a chat" : contextId ? "swipe-reply to a message we don't know" : "no chat code"}${flushed ? `, delivered ${flushed} waiting` : ""}`);
  if (sid && body.trim()) return teamReplyTo(sid, body);
  // Not linked to a chat: help them, but only if a chat is open right now.
  const recent = (await db.cmd<string[]>(["ZRANGEBYSCORE", "chat:idx", Date.now() - DAY * 1000, "+inf"])) ?? [];
  if (!recent.length) return flushed > 0;
  if (flushed) return true;
  await sendText(phone, "To answer a website chat, swipe right on its message and reply, or start your message with the chat code, e.g. #K7Q2.", "chat");
  return true;
}

export async function recentChats(limit = 60): Promise<ChatMeta[]> {
  const ids = (await db.cmd<string[]>(["ZREVRANGE", "chat:idx", 0, limit - 1])) ?? [];
  if (!ids.length) return [];
  const rows = await db.pipeline(ids.map((id) => ["HGET", "chat:meta", id]));
  return rows.map((r) => (r ? (JSON.parse(String(r)) as ChatMeta) : null)).filter((x): x is ChatMeta => !!x);
}

export { getMeta as getChat };
