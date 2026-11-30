import "server-only";

// Live website chat relayed through WhatsApp. A shopper writes on the site → the message goes to the
// team's WhatsApp from the shop number → a team member swipes-to-reply (or starts with #CODE) → the
// reply appears in the shopper's chat window. The admin can also answer from Admin → WhatsApp.

import { db } from "@/lib/db";
import { normPhone } from "@/lib/wa";
import { provider, sendTemplate, sendText } from "@/lib/whatsapp";
import { defaultChatConfig, type ChatConfig, type ChatMeta, type ChatMsg } from "@/lib/wa-chat-config";

const DAY = 86400;
const KEEP = 30 * DAY; // chats are kept for 30 days
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export async function getChatConfig(): Promise<ChatConfig> {
  const raw = await db.cmd<string | null>(["GET", "chat:config"]).catch(() => null);
  const v = raw ? (JSON.parse(raw) as Partial<ChatConfig>) : {};
  return { ...defaultChatConfig, ...v };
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

async function push(sid: string, msg: ChatMsg) {
  await db.pipeline([["RPUSH", `chat:s:${sid}`, JSON.stringify(msg)], ["EXPIRE", `chat:s:${sid}`, KEEP]]);
}

async function newCode(sid: string): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
    const ok = await db.cmd<string | null>(["SET", `chat:code:${code}`, sid, "NX", "EX", KEEP]);
    if (ok) return code;
  }
  return sid.slice(0, 6).toUpperCase();
}

/** A shopper's message from the website. */
export async function visitorMessage(sid: string, input: { name: string; phone: string; text: string; page: string }) {
  const now = new Date().toISOString();
  const text = input.text.trim().slice(0, 1500);
  let m = await getMeta(sid);
  if (!m) {
    m = { sid, code: await newCode(sid), name: "", phone: "", page: "", startedAt: now, lastAt: now, lastFrom: "you", lastText: "", count: 0, notify: "none" };
  }
  if (input.name.trim()) m.name = input.name.trim().slice(0, 60);
  const phone = normPhone(input.phone);
  if (phone) m.phone = phone;
  if (input.page) m.page = input.page.slice(0, 200);
  Object.assign(m, { lastAt: now, lastFrom: "you", lastText: text.slice(0, 160), count: m.count + 1 });
  await push(sid, { from: "you", text, at: now });
  await putMeta(m);
  await notifyTeam(m, text);
  return m;
}

/** Tell every team number about the new message. Falls back to the approved template when free text is refused. */
async function notifyTeam(m: ChatMeta, text: string) {
  const cfg = await getChatConfig();
  if (!cfg.team.length) {
    Object.assign(m, { notify: "none", notifyError: "No team number set in Admin → WhatsApp → Website chat" });
    return putMeta(m);
  }
  const who = [m.name || "Visitor", m.phone && `+${m.phone}`].filter(Boolean).join(" · ");
  const body = `💬 Website chat #${m.code} · ${who}\n\n${text}\n\n↩️ Swipe right on this message to reply, or start your message with #${m.code}`;
  let ok = false;
  let lastErr = "";
  for (const to of cfg.team) {
    const r = await sendText(to, body, "chat");
    if (r.id) {
      ok = true;
      await db.cmd(["SET", `chat:wamid:${r.id}`, JSON.stringify({ sid: m.sid, to, text }), "EX", 7 * DAY]);
    } else {
      lastErr = r.error ?? "";
      if (await viaTemplate(cfg, to, m, text)) ok = true;
    }
  }
  Object.assign(m, { notify: ok ? "sent" : "failed", notifyError: ok ? undefined : lastErr || "Could not reach the team" });
  await putMeta(m);
}

async function viaTemplate(cfg: ChatConfig, to: string, m: ChatMeta, text: string): Promise<boolean> {
  if (!cfg.template) return false;
  // Template values can't hold line breaks, tabs or long runs of spaces.
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const r = await sendTemplate({ to, template: cfg.template, language: cfg.templateLang, params: [`#${m.code}`, flat(m.name || "Visitor").slice(0, 60), flat(text).slice(0, 500)], kind: "chat", force: true });
  if (r.status !== "sent") return false;
  await db.cmd(["SET", `chat:wamid:${r.id}`, JSON.stringify({ sid: m.sid, to, text, template: true }), "EX", 7 * DAY]);
  return true;
}

/** Meta said a chat message didn't arrive (usually: that team number hasn't written to us in 24 h). */
export async function chatSendFailed(messageId: string, error?: string) {
  const raw = await db.cmd<string | null>(["GET", `chat:wamid:${messageId}`]);
  if (!raw) return;
  const { sid, to, text, template } = JSON.parse(raw) as { sid: string; to: string; text: string; template?: boolean };
  const m = await getMeta(sid);
  if (!m) return;
  const cfg = await getChatConfig();
  const ok = !template && (await viaTemplate(cfg, to, m, text));
  if (!ok) Object.assign(m, { notify: "failed", notifyError: error || "WhatsApp didn't deliver it to the team (no message from that team number in the last 24 hours)" });
  await putMeta(m);
}

async function teamReplyTo(sid: string, text: string) {
  const m = await getMeta(sid);
  if (!m) return false;
  const now = new Date().toISOString();
  await push(sid, { from: "team", text: text.trim().slice(0, 2000), at: now });
  Object.assign(m, { lastAt: now, lastFrom: "team", lastText: text.trim().slice(0, 160), count: m.count + 1 });
  await putMeta(m);
  return true;
}

/** Admin panel reply. */
export const adminReply = (sid: string, text: string) => teamReplyTo(sid, text);

/** A WhatsApp message from a team number. Returns true when it belonged to a website chat. */
export async function teamInbound(from: string, text: string, contextId?: string): Promise<boolean> {
  const cfg = await getChatConfig();
  const phone = normPhone(from);
  if (!phone || !cfg.team.map((t) => normPhone(t)).includes(phone)) return false;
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
  if (sid && body.trim()) return teamReplyTo(sid, body);
  // Not linked to a chat: help them, but only if a chat is open right now.
  const recent = (await db.cmd<string[]>(["ZRANGEBYSCORE", "chat:idx", Date.now() - DAY * 1000, "+inf"])) ?? [];
  if (!recent.length) return false;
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
