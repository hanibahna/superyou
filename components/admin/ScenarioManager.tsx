"use client";

// Admin › Pricing › Scenarios: saved sets of every pricing setting. One is live; switching writes the chosen
// set into the shop at once (website, app, feeds). Everything else on the pricing pages edits the live one.
import { useState } from "react";
import type { Pack } from "@/lib/pricing-scenarios";
import { Card } from "./fields";

type Item = { id: string; name: string; note: string; updatedAt: string; summary: Record<string, string | number>; changes: string[]; pack: Pack };
type View = { active: string | null; unsaved: string[]; items: Item[]; history: { i: number; at: string; by: string; from: string; to: string }[] };

const LABELS: Record<string, string> = {
  allDiscounts: "All discounts", storeWide: "Store-wide discount", blackFriday: "Black Friday prices", codes: "Discount codes",
  minMargin: "Minimum margin", superPrice: "SuperPrice", superPrime: "SuperPrime", subscribe: "Subscribe & save",
  bulk: "Bulk buy", delivery: "Delivery", welcome: "Welcome offers",
};
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function ScenarioManager({ initial }: { initial: View }) {
  const [v, setV] = useState<View>(initial);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newFrom, setNewFrom] = useState("live");

  const call = async (body: Record<string, unknown>, done: string) => {
    setBusy(String(body.action)); setMsg(null);
    const r = await fetch("/api/admin/pricing-scenarios/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Network error" };
    setBusy("");
    if (r?.ok) { setV(j as View); setMsg({ ok: true, text: done }); return true; }
    setMsg({ ok: false, text: j.error ?? "Could not save" }); return false;
  };
  const live = v.items.find((x) => x.id === v.active);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Pricing scenarios</h1>
        <p className="text-sm text-muted">Each scenario keeps its own copy of every pricing setting: discounts and codes, Black Friday, minimum margins, SuperPrice, SuperPrime, Subscribe & save, bulk buy, routine sets, Club rewards, welcome offers, delivery fees and import pricing. One is live. Switching changes prices on the website and app at once; supplier costs are never touched.</p>
      </div>
      {msg && <p className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-sale"}`}>{msg.text}</p>}

      {live && (
        <Card title={`Live now: ${live.name}`} sub="Changes you make on the other pricing pages (Discounts & codes, Margins, SuperPrime…) belong to this scenario. They are saved into it automatically when you switch, or now with the button.">
          {v.unsaved.length ? (
            <>
              <p className="text-sm font-semibold">Changed since this scenario was last saved:</p>
              <ul className="mt-1 max-h-40 list-disc overflow-auto ps-5 text-xs text-muted">{v.unsaved.map((l) => <li key={l} className="break-all">{l}</li>)}</ul>
              <button disabled={!!busy} onClick={() => call({ action: "capture" }, `Saved into "${live.name}".`)} className="mt-3 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save into “{live.name}”</button>
            </>
          ) : <p className="text-sm text-muted">Everything live is saved in this scenario.</p>}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {v.items.map((it) => {
          const isLive = it.id === v.active;
          return (
            <div key={it.id} className={`rounded-xl border bg-white p-4 ${isLive ? "border-ink ring-1 ring-ink" : "border-line"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <input defaultValue={it.name} onBlur={(e) => e.target.value.trim() && e.target.value !== it.name && call({ action: "rename", id: it.id, name: e.target.value }, "Renamed.")} className="w-full rounded border border-transparent px-1 text-lg font-semibold hover:border-line focus:border-ink" aria-label="Scenario name" />
                  <input defaultValue={it.note} placeholder="Note (when to use it)" onBlur={(e) => e.target.value !== it.note && call({ action: "rename", id: it.id, note: e.target.value }, "Note saved.")} className="mt-0.5 w-full rounded border border-transparent px-1 text-xs text-muted hover:border-line focus:border-ink" aria-label="Scenario note" />
                </div>
                {isLive ? <span className="rounded-full bg-ink px-3 py-1 text-xs font-bold text-white">LIVE</span> : <button disabled={!!busy} onClick={() => setConfirm(confirm === it.id ? null : it.id)} className="rounded-full bg-brand-500 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Make live</button>}
              </div>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                {Object.entries(it.summary).map(([k, val]) => <div key={k} className="contents"><dt className="text-muted">{LABELS[k] ?? k}</dt><dd>{String(val)}</dd></div>)}
              </dl>
              {confirm === it.id && (
                <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">
                  <p className="font-semibold">Switch the shop to “{it.name}”?</p>
                  {it.changes.length ? <ul className="mt-1 max-h-48 list-disc overflow-auto ps-5 text-xs">{it.changes.map((l) => <li key={l} className="break-all">{l}</li>)}</ul> : <p className="text-xs">Same settings as live now.</p>}
                  <p className="mt-2 text-xs text-muted">The current live settings are saved into “{live?.name}” first, and you can undo from History.</p>
                  <div className="mt-2 flex gap-2">
                    <button disabled={!!busy} onClick={async () => (await call({ action: "switch", id: it.id }, `“${it.name}” is live. New prices show on the website and app within about a minute.`)) && setConfirm(null)} className="rounded-full bg-ink px-4 py-1.5 font-semibold text-white disabled:opacity-50">{busy === "switch" ? "Switching…" : "Yes, make it live"}</button>
                    <button onClick={() => setConfirm(null)} className="rounded-full border border-line px-4 py-1.5">Cancel</button>
                  </div>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                {!isLive && <button onClick={() => setEdit(edit === it.id ? null : it.id)} className="underline">{edit === it.id ? "Close" : "Edit main settings"}</button>}
                {isLive && <span className="text-xs text-muted">Edit the live scenario on the pricing pages above.</span>}
                <button disabled={!!busy} onClick={() => call({ action: "create", name: `${it.name} (copy)`, from: it.id }, "Copy made.")} className="underline">Duplicate</button>
                {!isLive && <button disabled={!!busy} onClick={() => window.confirm(`Delete “${it.name}”?`) && call({ action: "delete", id: it.id }, "Deleted.")} className="text-sale underline">Delete</button>}
                <span className="ms-auto text-xs text-muted">Saved {when(it.updatedAt)}</span>
              </div>
              {edit === it.id && !isLive && <QuickEdit pack={it.pack} busy={!!busy} onSave={(pack) => call({ action: "edit", id: it.id, pack }, `“${it.name}” saved.`).then((ok) => ok && setEdit(null))} />}
            </div>
          );
        })}
      </div>

      <Card title="New scenario" sub="Start from the settings live now, or copy a saved scenario, then edit it here or make it live and fine-tune it on the pricing pages.">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">Name<input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Summer sale" className="mt-1 block rounded-lg border border-line px-3 py-2" /></label>
          <label className="text-sm">Start from<select value={newFrom} onChange={(e) => setNewFrom(e.target.value)} className="mt-1 block rounded-lg border border-line px-3 py-2"><option value="live">Settings live now</option>{v.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <button disabled={!!busy || !newName.trim()} onClick={async () => (await call({ action: "create", name: newName, from: newFrom }, `“${newName}” saved (not live).`)) && setNewName("")} className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save scenario</button>
        </div>
      </Card>

      <Card title="History" sub="Every switch, newest first. Undo puts back exactly the settings that were live before that switch.">
        {v.history.length ? (
          <ul className="divide-y divide-line text-sm">
            {v.history.map((h) => (
              <li key={h.i} className="flex flex-wrap items-center gap-3 py-2">
                <span className="text-muted">{when(h.at)}</span><span>{h.from} → <b>{h.to}</b></span><span className="text-xs text-muted">by {h.by}</span>
                <button disabled={!!busy} onClick={() => window.confirm("Put back the settings that were live before this switch?") && call({ action: "undo", index: h.i }, "Undone: the earlier settings are live again.")} className="ms-auto underline">Undo</button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No switches yet.</p>}
      </Card>
    </div>
  );
}

/** The settings people change most, for a scenario that isn't live. Everything else: make it live and use the pricing pages. */
function QuickEdit({ pack, busy, onSave }: { pack: Pack; busy: boolean; onSave: (p: Pack) => void }) {
  const [p, setP] = useState<Pack>(() => JSON.parse(JSON.stringify(pack)) as Pack);
  const store = p.promotions.discounts.find((d) => !d.code && d.minSubtotal === 0 && d.scope.kind === "all" && !d.id.startsWith("bf"));
  const bf = p.promotions.discounts.filter((d) => d.id.startsWith("bf-"));
  const set = (f: (x: Pack) => void) => setP((x) => { const y = JSON.parse(JSON.stringify(x)) as Pack; f(y); return y; });
  const num = (label: string, val: number, on: (n: number) => void, step = 1) => (
    <label className="text-sm">{label}<input type="number" step={step} inputMode="decimal" value={val} onChange={(e) => on(Number(e.target.value) || 0)} className="mt-1 block w-full rounded-lg border border-line px-3 py-2" /></label>
  );
  const box = (label: string, val: boolean, on: (b: boolean) => void) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={val} onChange={(e) => on(e.target.checked)} />{label}</label>
  );
  return (
    <div className="mt-3 space-y-4 rounded-lg bg-[#f5f6f5] p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {box("All discounts on (master switch)", !p.promotions.paused, (b) => set((x) => { x.promotions.paused = !b; }))}
        {store ? box(`Store-wide discount “${store.name}” on`, store.enabled, (b) => set((x) => { x.promotions.discounts.find((d) => d.id === store.id)!.enabled = b; })) : <span className="text-xs text-muted">No store-wide discount in this scenario.</span>}
        {store && num(`Store-wide discount (${store.type === "percent" ? "%" : "$"})`, store.value, (n) => set((x) => { x.promotions.discounts.find((d) => d.id === store.id)!.value = n; }))}
        {bf.length > 0 && box(`Black Friday prices on (${bf.length} brand rules)`, bf.some((d) => d.enabled), (b) => set((x) => { x.promotions.discounts.forEach((d) => { if (d.id.startsWith("bf-")) d.enabled = b; }); }))}
        {num("Minimum margin (%)", p.margins.floorPct, (n) => set((x) => { x.margins.floorPct = n; }))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {box("SuperPrice on", p.growth.priceMatch.enabled, (b) => set((x) => { x.growth.priceMatch.enabled = b; }))}
        {num("SuperPrice: % below cheaper shops", p.growth.priceMatch.beatPct, (n) => set((x) => { x.growth.priceMatch.beatPct = n; }), 0.5)}
        <span />
        {box("SuperPrime on", p.growth.prime.enabled, (b) => set((x) => { x.growth.prime.enabled = b; }))}
        {num("SuperPrime $/month", p.growth.prime.monthlyPrice, (n) => set((x) => { x.growth.prime.monthlyPrice = n; }), 0.01)}
        {num("SuperPrime $/year (0 = off)", p.growth.prime.yearlyPrice ?? 0, (n) => set((x) => { x.growth.prime.yearlyPrice = n; }), 0.01)}
        {num("SuperPrime free delivery from $", p.growth.prime.freeMin, (n) => set((x) => { x.growth.prime.freeMin = n; }))}
        {num("SuperPrime free trial (months)", p.growth.prime.trialMonths, (n) => set((x) => { x.growth.prime.trialMonths = Math.round(n); }))}
        <span />
        {box("Subscribe & save on", p.growth.subscribe.enabled, (b) => set((x) => { x.growth.subscribe.enabled = b; }))}
        {num("Subscribe & save %", Math.max(p.growth.subscribe.monthly, p.growth.subscribe.quarterly), (n) => set((x) => { x.growth.subscribe.monthly = n; x.growth.subscribe.quarterly = n; }))}
        <span />
        {box("Bulk buy on", p.growth.bulk.enabled, (b) => set((x) => { x.growth.bulk.enabled = b; }))}
        {num("Bulk buy % (0 = same as subscribe)", p.growth.bulk.pct, (n) => set((x) => { x.growth.bulk.pct = n; }))}
        <span />
        {num("Delivery fee $", p.delivery.fee, (n) => set((x) => { x.delivery.fee = n; }), 0.5)}
        {num("Free delivery over $", p.delivery.freeThreshold, (n) => set((x) => { x.delivery.freeThreshold = n; }))}
        {num("Minimum order $", p.checkout.minOrder, (n) => set((x) => { x.checkout.minOrder = n; }))}
        {num("Sign-up offer %", p.growth.popup.percent, (n) => set((x) => { x.growth.popup.percent = n; }))}
        {num("First app order %", p.growth.apps.firstPct, (n) => set((x) => { x.growth.apps.firstPct = n; }))}
      </div>
      <button disabled={busy} onClick={() => onSave(p)} className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save this scenario</button>
      <p className="text-xs text-muted">Saving does not change the shop: this scenario is not live.</p>
    </div>
  );
}
