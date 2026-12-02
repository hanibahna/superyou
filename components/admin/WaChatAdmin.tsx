"use client";

// Admin → WhatsApp → Website chat: choose plain button / pop-up card / live chat, edit the texts,
// and read or answer live chats (the team can also answer straight from WhatsApp).

import { useEffect, useState } from "react";
import { defaultChatConfig, type ChatConfig, type ChatMeta, type ChatMode, type ChatMsg } from "@/lib/wa-chat-config";
import { Area, Card, Select, Text, Toggle, inputCls } from "./fields";
import { MediaView } from "@/components/WaChat";

const API = "/api/admin/whatsapp/chat/";

export function WaChatAdmin() {
  const [c, setC] = useState<ChatConfig | null>(null);
  const [chats, setChats] = useState<ChatMeta[]>([]);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [teamRaw, setTeamRaw] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const reload = () =>
    fetch(API, { cache: "no-store" }).then((r) => r.json()).then((d) => {
      setC((x) => x ?? { ...defaultChatConfig, ...d.config });
      setTeamRaw((x) => x || (d.config?.team ?? []).join(", "));
      setChats(d.chats ?? []);
      setReady(!!d.liveReady);
    }).catch(() => setMsg({ ok: false, text: "Could not load" }));
  useEffect(() => {
    reload();
    const id = setInterval(reload, 15000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!c) return <p className="text-sm text-muted">Loading…</p>;
  const up = (p: Partial<ChatConfig>) => { setC({ ...c, ...p }); setMsg(null); };
  const save = async () => {
    setBusy(true);
    const team = teamRaw.split(/[,\s]+/).map((x) => x.replace(/\D/g, "")).filter(Boolean);
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ config: { ...c, team } }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : { error: "Network error" };
    setBusy(false);
    setMsg(r?.ok ? { ok: true, text: "Saved ✓ (the shop shows it on the next page load)" } : { ok: false, text: d.error ?? "Could not save" });
    if (r?.ok) setC({ ...c, team });
  };

  return (
    <div className="space-y-5">
      <Card
        title="Website chat"
        sub="What the green WhatsApp button in the corner of the shop does."
        actions={
          <div className="flex items-center gap-3">
            {msg && <span className={`text-sm ${msg.ok ? "text-brand-600" : "text-sale"}`}>{msg.text}</span>}
            <button onClick={save} disabled={busy} className="rounded-lg bg-brand-500 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {([
            ["button", "Simple button", "Opens WhatsApp straight away (computers only, as before)."],
            ["popup", "Pop-up card", "A chat-style card with quick choices. Each choice opens WhatsApp with the message already typed."],
            ["live", "Live chat on the site", "Shoppers chat on the website. Your team gets each message on WhatsApp and their replies appear on the site."],
          ] as [ChatMode, string, string][]).map(([v, label, text]) => (
            <button key={v} onClick={() => up({ mode: v })} className={`rounded-xl border-2 p-3 text-start text-sm transition ${c.mode === v ? "border-brand-500 bg-brand-50" : "border-line hover:border-ink"}`}>
              <b className="block">{label}{v === "popup" && <span className="ms-1 text-xs font-normal text-muted">(recommended)</span>}</b>
              <span className="text-xs text-muted">{text}</span>
            </button>
          ))}
        </div>
        {c.mode === "live" && !ready && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">WhatsApp isn&apos;t connected, so the shop shows the pop-up card until it is.</p>}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Text label="Shop WhatsApp number" hint="Digits with country code. Shoppers write to this number." value={c.number} onChange={(number) => up({ number: number.replace(/\D/g, "") })} placeholder="96176628656" />
          <Text label="Title" value={c.title} onChange={(title) => up({ title })} />
          <Text label="Greeting" value={c.greeting} onChange={(greeting) => up({ greeting })} />
          <Text label="Hours / reply time" value={c.hours} onChange={(hours) => up({ hours })} />
        </div>
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium">Quick choices <span className="font-normal text-muted">(button text → message sent)</span></p>
          {c.choices.map((ch, i) => (
            <div key={i} className="mb-2 flex gap-2">
              <input value={ch.label} onChange={(e) => up({ choices: c.choices.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} placeholder="Button" className={`${inputCls} max-w-[180px]`} />
              <input value={ch.text} onChange={(e) => up({ choices: c.choices.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} placeholder="Message" className={inputCls} />
              <button onClick={() => up({ choices: c.choices.filter((_, j) => j !== i) })} className="rounded-lg px-3 text-sm text-sale hover:bg-red-50" aria-label="Remove">✕</button>
            </div>
          ))}
          {c.choices.length < 6 && <button onClick={() => up({ choices: [...c.choices, { label: "", text: "" }] })} className="text-sm font-semibold text-brand-600">+ Add a choice</button>}
          <p className="mt-1 text-xs text-muted">A choice whose message is START signs the shopper up for WhatsApp offers. It isn&apos;t shown in live chat.</p>
        </div>
        {c.mode === "live" && (
          <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
            <Text label="Team WhatsApp numbers" hint="Who receives website messages, comma separated, with country code. Not shown to shoppers." value={teamRaw} onChange={(v) => { setTeamRaw(v); setMsg(null); }} placeholder="9613…, 96170…" />
            <div className="grid grid-cols-[1fr_90px] gap-2">
              <Text label="Back-up template (optional)" hint={<>WhatsApp only lets us write to a team number that messaged the shop number in the last 24 hours. Send it any message once a day, or create a Utility template like <i>New website chat {"{{1}}"} from {"{{2}}"}: {"{{3}}"}</i> and put its name here.</>} value={c.template} onChange={(template) => up({ template: template.trim().toLowerCase() })} placeholder="website_chat" />
              <Select label="Language" value={c.templateLang} onChange={(templateLang) => up({ templateLang })} options={[["en", "en"], ["en_US", "en_US"], ["ar", "ar"], ["fr", "fr"]]} />
            </div>
            <div className="space-y-3 rounded-xl border border-line p-4 sm:col-span-2">
              <Toggle label="Instant auto-reply" hint="When a shopper writes on the site, they get a reply at once, signed with a rep name. Names are given in turn, and the same chat keeps the same name. It doesn't count as an answer: the team is still told, and the chat stays Waiting." checked={c.autoReply} onChange={(autoReply) => up({ autoReply })} />
              {c.autoReply && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Area label="During opening hours" hint="{customer} = shopper's first name · {rep} = rep name" value={c.autoText} onChange={(autoText) => up({ autoText })} rows={3} />
                  <Area label="Outside opening hours" hint="Same tags. Don't promise 'in a moment' when nobody is on." value={c.autoAfterText} onChange={(autoAfterText) => up({ autoAfterText })} rows={3} />
                  <Text label="Rep names (in turn)" hint="Comma separated. Use names your team answers as: each team reply in that chat shows the same name, and the team's WhatsApp is told which name to use." value={c.reps.join(", ")} onChange={(v) => up({ reps: v.split(",").map((x) => x.trim()).filter(Boolean) })} />
                  <div>
                    <p className="mb-1 text-sm font-medium">Opening hours <span className="font-normal text-muted">(Beirut time)</span></p>
                    <div className="mb-2 flex flex-wrap gap-1">
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => (
                        <button key={d} type="button" onClick={() => up({ openDays: c.openDays.includes(i) ? c.openDays.filter((x) => x !== i) : [...c.openDays, i].sort() })} className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${c.openDays.includes(i) ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line text-muted"}`}>{d}</button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <input type="time" value={c.openFrom} onChange={(e) => up({ openFrom: e.target.value })} className={`${inputCls} max-w-[120px]`} />
                      <span>to</span>
                      <input type="time" value={c.openTo} onChange={(e) => up({ openTo: e.target.value })} className={`${inputCls} max-w-[120px]`} />
                    </div>
                  </div>
                </div>
              )}
            </div>
            <p className="text-xs text-muted sm:col-span-2">Shoppers must give their WhatsApp number. If they have left the page when you reply, the team numbers get a link that opens a chat with them on your own WhatsApp, with your reply already typed: one tap to send.</p>
          </div>
        )}
      </Card>

      {(c.mode === "live" || chats.length > 0) && (
        <Card title="Live chats" sub="Last 30 days. Answer here, or on WhatsApp by swiping right on the message (or starting with #CODE).">
          {!chats.length && <p className="text-sm text-muted">No chats yet.</p>}
          <ul className="divide-y divide-line">
            {chats.map((m) => (
              <li key={m.sid}>
                <button onClick={() => setOpen(open === m.sid ? null : m.sid)} className="flex w-full items-center gap-3 py-3 text-start text-sm">
                  <span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[11px] text-white">#{m.code}</span>
                  <span className="min-w-0 flex-1">
                    <b>{m.name || "Visitor"}</b>{m.phone && <span className="text-muted"> · +{m.phone}</span>}
                    <span className="block truncate text-xs text-muted">{m.lastFrom === "team" ? "You: " : ""}{m.lastText}</span>
                  </span>
                  {m.lastFrom === "you" && <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800">Waiting</span>}
                  {m.notify === "failed" && <span title={m.notifyError} className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">Not on WhatsApp</span>}
                  {(m.waActive || m.handoff) && <span className="rounded-full bg-[#DCF8C6] px-2 py-0.5 text-[11px] font-bold text-[#075E54]">Left the site: continue on WhatsApp</span>}
                  {m.forward === "failed" && <span title={m.forwardError} className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">Team not reached</span>}
                  <span className="text-xs text-muted">{new Date(m.lastAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span>
                </button>
                {open === m.sid && <Thread meta={m} onSent={reload} />}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Thread({ meta, onSent }: { meta: ChatMeta; onSent: () => void }) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => fetch(`${API}?sid=${meta.sid}`, { cache: "no-store" }).then((r) => r.json()).then((d) => setMsgs(d.messages ?? [])).catch(() => {});
  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.sid]);
  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sid: meta.sid, text }) }).catch(() => null);
    setBusy(false);
    if (r?.ok) { setText(""); load(); onSent(); }
  };
  return (
    <div className="mb-3 rounded-xl bg-[#ECE5DD] p-3">
      {meta.notify === "failed" && <p className="mb-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Not delivered to the team&apos;s WhatsApp: {meta.notifyError}. Answer here instead.</p>}
      {meta.forward === "failed" && <p className="mb-2 rounded-lg bg-red-50 p-2 text-xs text-red-800">{meta.forwardError}</p>}
      {meta.phone && <a href={`https://wa.me/${meta.phone}`} target="_blank" rel="noreferrer" className="mb-2 inline-block rounded-full bg-[#25D366] px-3 py-1 text-xs font-bold text-white">Chat with +{meta.phone} on WhatsApp</a>}
      {meta.page && <p className="mb-2 text-[11px] text-black/50">Started on {meta.page}. Replies show on the site while the shopper is on it; once they leave, the team gets a link to carry on from its own WhatsApp.</p>}
      <div className="max-h-80 space-y-1.5 overflow-y-auto">
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.from === "team" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-1.5 text-sm shadow-sm ${m.from === "team" ? "bg-[#DCF8C6]" : "bg-white"}`}>
              {m.by && m.from === "team" && <span className="block text-[11px] font-bold text-[#075E54]">{m.by}{m.auto ? " · auto-reply" : ""}</span>}
              {m.media && <MediaView media={m.media} src={`/api/chat/media/?sid=${meta.sid}&i=${i}`} />}
              {m.text}
              {m.via === "whatsapp" && <span className="ms-2 text-[10px] font-semibold text-[#075E54]">WhatsApp</span>}
              <span className="ms-2 text-[10px] text-black/40">{new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Reply…" className={`${inputCls} bg-white`} />
        <button onClick={send} disabled={busy || !text.trim()} className="rounded-lg bg-[#25D366] px-4 text-sm font-semibold text-white disabled:opacity-50">Send</button>
      </div>
    </div>
  );
}
