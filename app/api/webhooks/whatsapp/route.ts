import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { handleInbound, handleStatus } from "@/lib/whatsapp";

// Meta / 360dialog / WATI webhook: delivery receipts, replies and STOP opt-outs.
// Meta verification: set the verify token to WHATSAPP_VERIFY_TOKEN.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get("hub.mode") === "subscribe" && sp.get("hub.verify_token") && sp.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN)
    return new NextResponse(sp.get("hub.challenge") ?? "", { status: 200 });
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  // Sign-check the exact bytes Meta sent (not re-encoded text).
  const buf = Buffer.from(await req.arrayBuffer());
  const raw = buf.toString("utf8");
  // Meta signs webhooks with the app secret; check it when configured. Stray spaces/line breaks from pasting are ignored.
  // A Meta app secret is 32 hex characters (WHATSAPP_APP_SECRET, or META_APP_SECRET as a back-up). A value that isn't one
  // was pasted by mistake: until it's corrected, accept only events addressed to our own WhatsApp number (checked below).
  const clean = (v?: string) => v?.trim().replace(/^["']|["']$/g, "");
  const secrets = [clean(process.env.WHATSAPP_APP_SECRET), clean(process.env.META_APP_SECRET)].filter((v): v is string => !!v && /^[a-f0-9]{32}$/i.test(v));
  const strict = /^[a-f0-9]{32}$/i.test(clean(process.env.WHATSAPP_APP_SECRET) ?? ""); // the main secret is a real one: no leniency
  const sig = req.headers.get("x-hub-signature-256")?.trim() ?? null;
  const signedOk = !!sig && secrets.some((k) => {
    const expected = "sha256=" + createHmac("sha256", k).update(buf).digest("hex");
    return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  });
  const secret = signedOk ? "ok" : undefined;
  const unverified = !!sig && !signedOk && !strict && process.env.WHATSAPP_PROVIDER?.toLowerCase() !== "360dialog";
  if (unverified) console.warn("[wa hook] no matching Meta app secret saved (WHATSAPP_APP_SECRET should be this app's 32-character secret): signature not checked, only events for our own number accepted");
  if (sig && strict) {
    if (!signedOk) {
      console.error(`[wa hook] rejected: bad signature (the saved 32-character secret isn't this app's; ${secrets.length} checked)`);
      return new NextResponse("Bad signature", { status: 401 });
    }
  }
  // Optional shared secret in the URL (?key=...) for 360dialog / WATI.
  const key = process.env.WHATSAPP_WEBHOOK_KEY;
  if (key && !sig && req.nextUrl.searchParams.get("key") !== key) return new NextResponse("Forbidden", { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  try {
    // Cloud API format (Meta and 360dialog).
    let entries = (body.entry as { changes?: { value?: Record<string, unknown> }[] }[] | undefined) ?? [];
    // Without a verified signature, only take events sent to our own WhatsApp number.
    if (unverified) {
      const ours = process.env.WHATSAPP_PHONE_NUMBER_ID;
      entries = entries.map((e) => ({ ...e, changes: (e.changes ?? []).filter((c) => !!ours && (c.value?.metadata as { phone_number_id?: string } | undefined)?.phone_number_id === ours) }));
    }
    {
      const vs = entries.flatMap((e) => (e.changes ?? []).map((c) => c.value ?? {}));
      const ms = vs.flatMap((v) => (v.messages as { from: string; type: string; context?: { id?: string } }[]) ?? []);
      const ss = vs.flatMap((v) => (v.statuses as { status: string; errors?: { code?: number; title?: string }[] }[]) ?? []);
      console.log(`[wa hook] sig=${sig ? (secret ? "ok" : "unchecked") : "none"} messages=${ms.map((m) => `${m.type} from …${m.from.slice(-4)}${m.context?.id ? " (reply)" : ""}`).join(", ") || 0} statuses=${ss.map((s) => s.status + (s.errors?.[0] ? ` [${s.errors[0].code} ${s.errors[0].title}]` : "")).join(", ") || 0}`);
    }
    for (const e of entries)
      for (const ch of e.changes ?? []) {
        const v = ch.value ?? {};
        const names = new Map(((v.contacts as { wa_id: string; profile?: { name?: string } }[]) ?? []).map((c) => [c.wa_id, c.profile?.name]));
        type Media = { id: string; caption?: string; mime_type?: string; filename?: string };
        for (const m of (v.messages as { from: string; type: string; text?: { body: string }; button?: { text: string; payload?: string }; interactive?: { button_reply?: { title: string } }; image?: Media; sticker?: Media; audio?: Media; video?: Media; document?: Media; context?: { id?: string } }[]) ?? []) {
          // First time someone opens a chat with us: Meta asks for our welcome message.
          if (m.type === "request_welcome") {
            await (await import("@/lib/wa-profile")).sendWelcome(m.from).catch((e) => console.error("[welcome]", e));
            await handleInbound(m.from, "[opened the chat]", names.get(m.from));
            continue;
          }
          // WhatsApp price: "WP-XXXXXX" from the pop-up's tap-to-WhatsApp button → we reply with the code.
          if (m.text?.body && /\bWP-[A-Z0-9]{6}\b/i.test(m.text.body) && (await (await import("@/lib/waprice")).tapRequest(m.from, m.text.body).catch((e) => (console.error("[waprice]", e), false)))) {
            await handleInbound(m.from, m.text.body, names.get(m.from));
            continue;
          }
          // Bell contest: "BL-XXXXXX" from the contest card's tap-to-WhatsApp button → we reply with the code.
          if (m.text?.body && /\bBL-[A-F0-9]{6}\b/i.test(m.text.body) && (await (await import("@/lib/xmas-contest")).contestTap(m.from, m.text.body).catch((e) => (console.error("[contest]", e), false)))) {
            await handleInbound(m.from, m.text.body, names.get(m.from));
            continue;
          }
          // Christmas gift hunt: "XM-XXXXXX" from the hunt's tap-to-WhatsApp button → we reply with the code.
          if (m.text?.body && /\bXM-[A-Z0-9]{6}\b/i.test(m.text.body) && (await (await import("@/lib/xmas-store")).huntTap(m.from, m.text.body).catch((e) => (console.error("[xmas]", e), false)))) {
            await handleInbound(m.from, m.text.body, names.get(m.from));
            continue;
          }
          // Advent calendar: "ADVENT" from the advent page's button → join the daily door, reply with today's door.
          if (m.text?.body && (await (await import("@/lib/xmas-store")).adventJoin(m.from, m.text.body, names.get(m.from)).catch((e) => (console.error("[advent]", e), false)))) {
            await handleInbound(m.from, m.text.body, names.get(m.from));
            continue;
          }
          // A team member answering a website chat with a photo, sticker, voice note, video or file.
          if (m.type === "image" || m.type === "sticker" || m.type === "audio" || m.type === "video" || m.type === "document") {
            const md = m[m.type];
            if (md?.id && (await (await import("@/lib/wa-chat")).teamMedia(m.from, { kind: m.type, id: md.id, mime: md.mime_type, name: md.filename?.slice(0, 120) }, md.caption ?? "", m.context?.id).catch((e) => (console.error("[chat media]", e), false)))) continue;
          }
          // A team member answering a website chat (swipe-reply or #CODE).
          if (m.text?.body && (await (await import("@/lib/wa-chat")).teamInbound(m.from, m.text.body, m.context?.id).catch((e) => (console.error("[chat reply]", e), false)))) continue;
          // A shopper answering on WhatsApp after leaving a website chat: it joins that chat (contact still updated below).
          if (m.text?.body && (await (await import("@/lib/wa-chat")).shopperInbound(m.from, m.text.body).catch((e) => (console.error("[chat shopper]", e), false)))) {
            await handleInbound(m.from, m.text.body, names.get(m.from));
            continue;
          }
          // Supplier / courier tapping "Ready for pickup" / "Picked up" (or writing "READY PO-…").
          if ((m.button?.payload || m.text?.body) && (await (await import("@/lib/fulfil")).fulfilReply(m.from, m.button?.payload ?? "", m.text?.body ?? m.button?.text ?? "").catch((e) => (console.error("[fulfil reply]", e), false)))) continue;
          // A photo from our courier = proof of delivery (order number in the caption).
          if (m.type === "image" && m.image?.id && (await (await import("@/lib/fulfil")).podFromWhatsApp(m.from, m.image.id, m.image.caption ?? "").catch((e) => (console.error("[pod]", e), false)))) continue;
          const said = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.image?.caption ?? "";
          await handleInbound(m.from, said || `[${m.type}]`, names.get(m.from));
          // Anything else a customer writes goes to the team's own WhatsApp with a tap-to-chat link.
          await (await import("@/lib/wa-forward")).forwardInbound(m.from, said || (m.type === "image" ? "(sent a photo: open the chat to see it)" : m.type === "audio" ? "(sent a voice note: open the chat to hear it)" : `(sent a ${m.type})`), names.get(m.from)).catch((e) => console.error("[forward]", e));
        }
        for (const s of (v.statuses as { id: string; status: string; errors?: { title?: string; message?: string }[] }[]) ?? [])
          await handleStatus(s.id, s.status, s.errors?.[0]?.message ?? s.errors?.[0]?.title);
      }
    // WATI format.
    const ev = unverified ? "" : String(body.eventType ?? "");
    if (ev === "message" && body.waId) await handleInbound(String(body.waId), String(body.text ?? ""), String(body.senderName ?? ""));
    if (ev.startsWith("sentMessage") && (body.whatsappMessageId || body.id)) {
      const st = ev.replace("sentMessage", "").replace(/_v2$/, "").toLowerCase();
      await handleStatus(String(body.whatsappMessageId ?? body.id), st === "" ? "sent" : st);
    }
  } catch (e) {
    console.error("[whatsapp webhook]", e);
  }
  return NextResponse.json({ ok: true });
}
