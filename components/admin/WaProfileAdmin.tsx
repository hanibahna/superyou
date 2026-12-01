"use client";

import { useEffect, useState } from "react";
import { Area, Card, ListInput, MediaField, Select, Text, Toggle } from "./fields";

type Profile = { about: string; description: string; email: string; address: string; websites: string[]; vertical: string; profile_picture_url?: string };
type Welcome = { enabled: boolean; text: string; prompts: string[] };
type Data = { profile: Profile | null; profileError?: string; number: { verified_name?: string; display_phone_number?: string; name_status?: string; new_name_status?: string; quality_rating?: string } | null; welcome: Welcome; defaults: { profile: Profile; welcome: Welcome } };

const VERTICALS: [string, string][] = [["BEAUTY", "Beauty, spa and salon"], ["RETAIL", "Shopping and retail"], ["HEALTH", "Medical and health"], ["OTHER", "Other"]];
const NAME_STATUS: Record<string, string> = { APPROVED: "Approved", AVAILABLE_WITHOUT_REVIEW: "Shown (not reviewed yet)", PENDING_REVIEW: "Waiting for Meta's review", DECLINED: "Declined by Meta", EXPIRED: "Expired", NONE: "None" };

/** Admin → WhatsApp → Profile & welcome: what shoppers see when they open a chat with the website number. */
export function WaProfileAdmin() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [p, setP] = useState<Profile | null>(null);
  const [w, setW] = useState<Welcome | null>(null);
  const [name, setName] = useState("SuperYou");
  const [pic, setPic] = useState("/brand/superyou-whatsapp.jpg");
  const load = (x: Data) => { setD(x); setP({ ...x.defaults.profile, ...(x.profile ?? {}) }); setW(x.welcome); setName(x.number?.verified_name || "SuperYou"); };
  useEffect(() => { fetch("/api/admin/whatsapp/profile/").then((r) => r.json()).then((x) => (x.error ? setErr(x.error) : load(x))).catch(() => setErr("Could not load the profile")); }, []);
  async function send(action: string, body: Record<string, unknown>, done: string) {
    setBusy(action); setMsg("");
    const r = await fetch("/api/admin/whatsapp/profile/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) });
    const x = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setMsg(`⚠️ ${x.error || "Failed"}`);
    load(x); setMsg(`✓ ${done}`);
  }
  if (err) return <Card title="Profile & welcome"><p className="text-sm text-red-700">{err}</p></Card>;
  if (!d || !p || !w) return <p className="text-sm text-muted">Loading…</p>;
  const btn = "rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {msg && <p className="rounded-lg bg-white p-3 text-sm lg:col-span-2">{msg}</p>}
      <Card title="Name and picture" sub={`Website number ${d.number?.display_phone_number ?? ""}`}>
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {d.profile?.profile_picture_url ? <img src={d.profile.profile_picture_url} alt="" className="h-20 w-20 rounded-full object-cover" /> : <div className="grid h-20 w-20 place-items-center rounded-full bg-line text-xs">No photo</div>}
          <div className="text-sm">
            <p className="font-semibold">{d.number?.verified_name || "—"}</p>
            <p className="text-muted">Name: {NAME_STATUS[d.number?.name_status ?? ""] ?? d.number?.name_status ?? "—"}{d.number?.new_name_status && d.number.new_name_status !== "NONE" ? ` · new name: ${NAME_STATUS[d.number.new_name_status] ?? d.number.new_name_status}` : ""}</p>
          </div>
        </div>
        <div className="mt-4 space-y-3">
          <MediaField label="Profile photo" hint="Square JPG or PNG, at least 640 × 640. WhatsApp shows it in a circle." value={pic} onChange={setPic} />
          <button disabled={!!busy || !pic} onClick={() => send("picture", { url: pic }, "Profile photo updated")} className={btn}>{busy === "picture" ? "Uploading…" : "Set as profile photo"}</button>
          <Text label="Display name" hint="Meta reviews a new name (usually 1–3 days). It must match the brand on superyoulb.com." value={name} onChange={setName} />
          <button disabled={!!busy || name === d.number?.verified_name} onClick={() => send("name", { name }, "Name sent to Meta for review")} className={btn}>{busy === "name" ? "Sending…" : "Request this name"}</button>
        </div>
      </Card>
      <Card title="Business profile" sub="Shown when a shopper taps our name in WhatsApp">
        <div className="space-y-3">
          <Text label={`About (${p.about.length}/139)`} value={p.about} onChange={(about) => setP({ ...p, about: about.slice(0, 139) })} />
          <Area label={`Description (${p.description.length}/512)`} rows={5} value={p.description} onChange={(description) => setP({ ...p, description: description.slice(0, 512) })} />
          <ListInput label="Websites (up to 2)" value={p.websites} onChange={(websites) => setP({ ...p, websites })} />
          <Text label="Email" value={p.email} onChange={(email) => setP({ ...p, email })} />
          <Text label="Address" value={p.address} onChange={(address) => setP({ ...p, address })} />
          <Select label="Category" value={p.vertical || "BEAUTY"} onChange={(vertical) => setP({ ...p, vertical })} options={VERTICALS} />
          <button disabled={!!busy} onClick={() => send("profile", { about: p.about, description: p.description, email: p.email, address: p.address, websites: p.websites, vertical: p.vertical || "BEAUTY" }, "Profile saved on WhatsApp")} className={btn}>{busy === "profile" ? "Saving…" : "Save profile"}</button>
        </div>
      </Card>
      <Card title="Welcome message" sub="Sent once, the first time someone opens a chat with the website number (before they type anything)">
        <div className="space-y-3">
          <Toggle label="Send the welcome message" checked={w.enabled} onChange={(enabled) => setW({ ...w, enabled })} />
          <Area label="Message" rows={12} value={w.text} onChange={(text) => setW({ ...w, text })} />
          <ListInput label="Quick questions (up to 4, shown as tap-to-send suggestions)" rows={4} value={w.prompts} onChange={(prompts) => setW({ ...w, prompts: prompts.slice(0, 4) })} />
          <div className="flex gap-2">
            <button disabled={!!busy} onClick={() => send("welcome", w, "Welcome message saved")} className={btn}>{busy === "welcome" ? "Saving…" : "Save welcome message"}</button>
            <button disabled={!!busy} onClick={async () => { const to = prompt("Send the saved welcome message to (WhatsApp number):", "96170777608"); if (!to) return; setBusy("test"); const r = await fetch("/api/admin/whatsapp/profile/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test", phone: to }) }); const x = await r.json().catch(() => ({})); setBusy(""); setMsg(r.ok ? `✓ Test sent to ${to}. If it doesn't arrive, that number hasn't written to us in the last 24 hours: send any message to the website number first, then try again.` : `⚠️ ${x.error || "Failed"}`); }} className="rounded-lg border border-line px-4 py-2 text-sm">{busy === "test" ? "Sending…" : "Send a test"}</button>
            <button onClick={() => setW(d.defaults.welcome)} className="rounded-lg border border-line px-4 py-2 text-sm">Reset to suggested text</button>
          </div>
        </div>
      </Card>
      <Card title="Preview">
        <div className="rounded-xl bg-[#efeae2] p-4">
          <div className="max-w-[85%] whitespace-pre-wrap rounded-lg bg-white p-3 text-sm shadow-sm">{w.enabled ? w.text : "(no welcome message)"}</div>
          <div className="mt-3 flex flex-wrap gap-2">{w.prompts.filter(Boolean).map((x) => <span key={x} className="rounded-full bg-white px-3 py-1 text-xs text-[#027eb5] shadow-sm">{x}</span>)}</div>
        </div>
      </Card>
    </div>
  );
}
