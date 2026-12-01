import "server-only";

// A customer writes to the website WhatsApp number (a reply to a campaign, an order message, a question):
// the team gets it on its own WhatsApp with the message quoted and a tap-to-chat link, so the
// conversation carries on from the team number. The customer is told once a day which number will answer.

import { db } from "@/lib/db";
import { getChatConfig } from "@/lib/wa-chat";
import { normPhone } from "@/lib/wa";
import { recentLog, sendText } from "@/lib/whatsapp";

const STOPWORDS = /^\s*(stop|start|unsubscribe|subscribe|إيقاف|الغاء|إلغاء)\s*$/i;
const fmt = (n: string) => (n.startsWith("961") ? `+961 ${n.slice(3, 5)} ${n.slice(5, 8)} ${n.slice(8)}` : `+${n}`);

export async function forwardInbound(from: string, text: string, name?: string): Promise<boolean> {
  const phone = normPhone(from);
  if (!phone || !text.trim() || STOPWORDS.test(text)) return false;
  const cfg = await getChatConfig();
  const team = cfg.team.map((t) => normPhone(t)).filter(Boolean);
  if (!team.length || team.includes(phone)) return false;
  // Supplier and courier numbers talk to the order system, not to the shop's customer chat.
  const f = (await (await import("@/lib/ops-store")).getOps()).fulfil;
  if ([f.supplierWhatsapp, f.courierWhatsapp, f.teamWhatsapp].map((x) => normPhone(x || "")).includes(phone)) return false;

  // What were they answering? The last message we sent them in the past 3 days.
  const last = (await recentLog(300)).find((e) => e.to === phone && !["reply", "forward", "forward-ack"].includes(e.kind) && Date.now() - Date.parse(e.at) < 3 * 864e5);
  const about = last
    ? last.kind.startsWith("campaign:") ? `a campaign (${last.template || "offer"})` : last.kind === "waprice" ? "the WhatsApp price code" : last.template ? `our “${last.template}” message` : "our last message"
    : "";
  const first = (name || "").trim().split(/\s+/)[0];
  const quote = text.trim().slice(0, 300).split("\n").map((l) => `> ${l}`).join("\n");
  const greet = `Hi${first ? ` ${first}` : ""}, it's superyoulb.com about your message:\n\n${quote}\n\n`;
  const link = `https://wa.me/${phone}?text=${encodeURIComponent(greet)}`;
  const body = `📩 WhatsApp to the website number · ${name?.trim() || "Customer"} (${fmt(phone)})${about ? `\nReplying to ${about}` : ""}\n\n${quote}\n\nTap to answer from your WhatsApp:\n${link}`;
  let ok = false;
  for (const to of team) if ((await sendText(to, body, "forward")).id) ok = true;

  // Tell the customer once a day that the team will answer from its own number.
  const told = await db.cmd<string | null>(["SET", `fwd:told:${phone}`, "1", "EX", 86400, "NX"]).catch(() => null);
  if (told) await sendText(phone, `Thanks for your message! 🙏 Our team will answer you shortly on WhatsApp from ${fmt(team[0])} (SuperYou).`, "forward-ack");
  return ok;
}
