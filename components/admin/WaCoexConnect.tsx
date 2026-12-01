"use client";

// Admin → WhatsApp → Setup: connect the team's WhatsApp Business app number to the shop (Coexistence).
// Opens Meta's sign-up window; the person scans the code shown there with the WhatsApp Business app.

import { useEffect, useRef, useState } from "react";
import { Card } from "./fields";

type St = { appId: string; configId: string; secret: boolean; current: string; pageUrl: string; state: { at: string; wabaId: string; phoneId: string; display?: string; name?: string; shopTokenWorks?: boolean; steps: { step: string; ok: boolean; detail?: string }[] } | null };
declare global { interface Window { FB?: { init: (o: object) => void; login: (cb: (r: { authResponse?: { code?: string } }) => void, o: object) => void }; fbAsyncInit?: () => void } }

export function WaCoexConnect() {
  const [st, setSt] = useState<St | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const ids = useRef<{ wabaId?: string; phoneId?: string; event?: string }>({});
  const code = useRef<string>("");
  const sending = useRef(false);
  const load = () => fetch("/api/admin/whatsapp/coex/").then((r) => r.json()).then(setSt).catch(() => {});
  useEffect(() => {
    load();
    // Full-page sign-up came back with ?code=…&state=coex: finish it, then clean the address bar.
    const u = new URL(window.location.href);
    const c = u.searchParams.get("code");
    if (c && u.searchParams.get("state") === "coex") {
      window.history.replaceState(null, "", u.pathname);
      setBusy(true); setMsg("Finishing the connection…");
      fetch("/api/admin/whatsapp/coex/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: c, page: true }) })
        .then(async (r) => { const d = await r.json().catch(() => ({})); setMsg(r.ok ? "Connected. See the steps below." : `⚠️ ${d.error}`); })
        .finally(() => { setBusy(false); load(); });
    } else if (u.searchParams.get("error_description")) setMsg(`Meta: ${u.searchParams.get("error_description")}`);
  }, []);
  useEffect(() => {
    if (!st?.appId || window.FB) return;
    window.fbAsyncInit = () => window.FB!.init({ appId: st.appId, autoLogAppEvents: true, xfbml: false, version: "v23.0" });
    const s = document.createElement("script");
    s.src = "https://connect.facebook.net/en_US/sdk.js"; s.async = true; s.defer = true; s.crossOrigin = "anonymous";
    document.body.appendChild(s);
  }, [st?.appId]);
  // Meta's window reports the new WhatsApp Business account and phone number ids by message.
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!/facebook\.com$/.test(new URL(e.origin).hostname)) return;
      try {
        const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (d?.type !== "WA_EMBEDDED_SIGNUP") return;
        ids.current = { wabaId: d.data?.waba_id, phoneId: d.data?.phone_number_id, event: d.event };
        if (d.event === "CANCEL") setMsg(`Stopped at: ${d.data?.current_step ?? "a step"}${d.data?.error_message ? ` (${d.data.error_message})` : ""}`);
        if (d.event === "ERROR") setMsg(`Meta: ${d.data?.error_message ?? "error"}`);
        void finish();
      } catch { /* other messages */ }
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  async function finish() {
    const { wabaId, phoneId } = ids.current;
    if (!code.current || !wabaId || !phoneId || sending.current) return;
    sending.current = true;
    setBusy(true); setMsg("Finishing the connection…");
    const r = await fetch("/api/admin/whatsapp/coex/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code.current, wabaId, phoneId }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false); setMsg(r.ok ? "Connected. See the steps below." : `⚠️ ${d.error}`);
    code.current = ""; sending.current = false; load();
  }
  function start() {
    if (!window.FB) return setMsg("Meta's sign-up is still loading. Try again in a few seconds.");
    setMsg("Follow Meta's window: choose “Connect your existing WhatsApp Business app”, then scan the code with the phone that has the number.");
    window.FB.login((r) => { if (r.authResponse?.code) { code.current = r.authResponse.code; void finish(); } else if (!ids.current.wabaId) setMsg("The window was closed before the end."); }, {
      config_id: st!.configId, response_type: "code", override_default_response_type: true,
      extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" },
    });
  }
  const s = st?.state;
  return (
    <Card title="One number: connect the WhatsApp Business app (Coexistence)" sub="The team keeps chatting in the WhatsApp Business app on the phone, and the shop sends campaigns, codes and order updates from the same number. Meta decides if the number is eligible.">
      <ol className="mb-3 list-decimal space-y-1 ps-5 text-sm text-muted">
        <li>On the phone with the number, update the WhatsApp Business app and keep it open.</li>
        <li>Press the button, log in to Facebook, choose <b>Connect your existing WhatsApp Business app</b>, and scan the QR code with the app.</li>
        <li>The shop then copies contacts and history, and connects messages. Nothing changes for customers until the shop is switched to the new number.</li>
      </ol>
      {!st?.secret && <p className="mb-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">Before the last step, add <b>META_APP_SECRET</b> in Vercel → Settings → Environment Variables (Meta → your app → App settings → Basic → App secret), then redeploy.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={busy || !st} onClick={start} className="rounded-lg bg-[#25d366] px-4 py-2 text-sm font-bold text-ink disabled:opacity-50">Connect WhatsApp Business app</button>
        {st?.pageUrl && <a href={st.pageUrl} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold">Or open the sign-up in this tab</a>}
        {msg && <span className="text-sm">{msg}</span>}
      </div>
      {s && (
        <div className="mt-4 rounded-lg bg-brand-50 p-3 text-sm">
          <p className="font-semibold">Last connection: {s.display ?? s.phoneId}{s.name ? ` · ${s.name}` : ""} ({new Date(s.at).toLocaleString()})</p>
          <ul className="mt-1 space-y-0.5">{s.steps.map((x) => <li key={x.step}>{x.ok ? "✓" : "✗"} {x.step}{x.detail ? ` — ${x.detail}` : ""}</li>)}</ul>
          <p className="mt-2 text-xs text-muted">WhatsApp Business account {s.wabaId} · phone number id {s.phoneId}{s.shopTokenWorks === false ? " · the shop's token can't use it yet: in Business Settings → System users, give the shop's system user access to this WhatsApp account" : s.shopTokenWorks ? " · the shop's token can send from it" : ""}</p>
        </div>
      )}
    </Card>
  );
}
