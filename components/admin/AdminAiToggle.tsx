"use client";

import { useState } from "react";
import { Card, Toggle } from "./fields";

/** Admin → Settings: switch the "Ask AI" bar on or off for the whole admin. */
export function AdminAiToggle({ initial, canEdit }: { initial: boolean; canEdit: boolean }) {
  const [on, setOn] = useState(initial);
  const [msg, setMsg] = useState("");
  const flip = async (v: boolean) => {
    setMsg("Saving…");
    const r = await fetch("/api/admin/assistant/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "toggle", enabled: v }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return setMsg(d.error ?? "Could not save");
    setOn(v);
    setMsg(v ? "On ✓ Reloading…" : "Off ✓ Reloading…");
    location.reload();
  };
  return (
    <div className="mb-6">
      <Card title="AI assistant in the admin" sub="An “Ask AI” bar at the top of every admin page. It says what it understood, lists the steps and every change, and saves only when you press Proceed; the last 3 AI changes can be undone. Uses the shop's Claude API key (a few cents per request), not a Claude subscription.">
        <div className="flex items-center gap-3">
          {canEdit ? <Toggle label="Show the AI assistant" checked={on} onChange={flip} /> : <p className="text-sm">The AI assistant is {on ? "on" : "off"}. Owners and managers can switch it.</p>}
          {msg && <span className="text-sm text-muted">{msg}</span>}
        </div>
      </Card>
    </div>
  );
}
