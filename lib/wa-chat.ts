import "server-only";

// Live website chat relayed through WhatsApp. A shopper writes on the site → the message goes to the
// team's WhatsApp from the shop number → a team member swipes-to-reply (or starts with #CODE) → the
// reply appears in the shopper's chat window. The admin can also answer from Admin → WhatsApp.

import { db } from "@/lib/db";
import { normPhone } from "@/lib/wa";
import { getContact, provider, sendTemplate, sendText, upsertContact } from "@/lib/whatsapp";
import { defaultChatConfig, type ChatConfig, type ChatMeta, type ChatMsg } from "@/lib/wa-chat-config";

const DAY = 86400;
const KEEP = 30 * DAY; // chats are kept for 30 days
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const AWAY_AFTER = 60; // seconds without a poll from the page = the shopper has left
const STOPSTART = /^\s*(stop|unsubscribe|cancel|stop all|start|subscribe|unstop|offers|إلغاء|الغاء|توقف|اشتراك|اشترك|عروض|ابدأ|arrêt|arreter)\s*$/i;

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
  Object.assign(m, { lastAt: now, lastFrom: "you", lastText: text.slice(0, 160), count: m.count + 1, waActive: false });
  await push(sid, { from: "you", text, at: now });
  await putMeta(m);
  await notifyTeam(m, text);
  return m;
}

/** The page polls while open; no poll for a minute means the shopper has left. */
export const markSeen = (sid: string) => db.cmd(["SET", `chat:seen:${sid}`, "1", "EX", AWAY_AFTER]).catch(() => null);
const onPage = async (sid: string) => !!(await db.cmd<string | null>(["GET", `chat:seen:${sid}`]).catch(() => null));

/** Tell every team number about the new message. Falls back to the approved template when free text is refused. */
async function notifyTeam(m: ChatMeta, text: string, viaWa = false) {
  const cfg = await getChatConfig();
  if (!cfg.team.length) {
    Object.assign(m, { notify: "none", notifyError: "No team number set in Admin → WhatsApp → Website chat" });
    return putMeta(m);
  }
  const who = [m.name || "Visitor", m.phone && `+${m.phone}`].filter(Boolean).join(" · ");
  const direct = m.phone && m.count <= 1 ? `\n\n📱 Or chat with them directly from your WhatsApp: ${shopperLink(m)}` : "";
  const body = `💬 Website chat #${m.code} · ${who}${viaWa ? " (replied on WhatsApp)" : ""}\n\n${text}\n\n↩️ Swipe right on this message to reply, or start your message with #${m.code}${direct}`;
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
  const { sid, to, text, template, visitor } = JSON.parse(raw) as { sid: string; to: string; text: string; template?: boolean; visitor?: boolean };
  const m = await getMeta(sid);
  if (!m) return;
  if (visitor) {
    // Free text to the shopper was refused (no WhatsApp message from them in 24 h): use the approved template.
    const ok = !template && (await replyViaTemplate(m, text));
    if (!ok) Object.assign(m, { forward: "failed", forwardError: error || "WhatsApp didn't deliver the reply to the shopper" });
    return putMeta(m);
  }
  const cfg = await getChatConfig();
  const ok = !template && (await viaTemplate(cfg, to, m, text));
  if (!ok) Object.assign(m, { notify: "failed", notifyError: error || "WhatsApp didn't deliver it to the team (no message from that team number in the last 24 hours)" });
  await putMeta(m);
}

async function teamReplyTo(sid: string, text: string) {
  const m = await getMeta(sid);
  if (!m) return false;
  const now = new Date().toISOString();
  const body = text.trim().slice(0, 2000);
  await push(sid, { from: "team", text: body, at: now });
  Object.assign(m, { lastAt: now, lastFrom: "team", lastText: body.slice(0, 160), count: m.count + 1 });
  // Shopper has left the page: the team carries on from its own WhatsApp (one tap, reply already typed).
  if (m.phone && !(await onPage(sid))) await handoffToTeam(m, body);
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
