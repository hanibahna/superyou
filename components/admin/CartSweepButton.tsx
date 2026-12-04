"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Admin → Abandoned carts: send any due reminders now (normally automatic). */
export function CartSweepButton() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  return (
    <span className="inline-flex items-center gap-2">
      <button onClick={async () => { setMsg("…"); const r = await fetch("/api/admin/carts/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sweep" }) }).then((x) => x.json()).catch(() => null); setMsg(r ? `${r.sent} reminder${r.sent === 1 ? "" : "s"} sent` : "Couldn't run"); router.refresh(); }} className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:bg-brand-50">Send due reminders now</button>
      {msg && <span className="text-xs text-muted">{msg}</span>}
    </span>
  );
}
