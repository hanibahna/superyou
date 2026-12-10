"use client";

import { useEffect, useMemo, useState } from "react";

// Admin → Products → NeoVitale removals. Items the last NeoVitale sync added can be removed here (and stay
// out: the sync never adds them again); items already excluded can be allowed back.
type Item = { id: string; sku: string; label: string; price: number; inStock: boolean; image?: string };
type Data = { added: { at: string | null; items: Item[] }; excluded: { vid: string; label: string }[] };

export function NeoRemovals() {
  const [d, setD] = useState<Data | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [all, setAll] = useState(false);
  const load = () => fetch(`/api/admin/neo-excluded/${all ? "?all=1" : ""}`, { cache: "no-store" }).then((r) => r.json()).then(setD);
  useEffect(() => { setD(null); setSel(new Set()); load(); }, [all]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(() => {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (d?.added.items ?? []).filter((x) => w.every((t) => x.label.toLowerCase().includes(t)));
  }, [d, q]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const post = async (body: object, ask: string) => {
    if (!window.confirm(ask)) return;
    setBusy(true); setMsg("");
    const r = await fetch("/api/admin/neo-excluded/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ error: "Failed" }));
    setBusy(false);
    setMsg(r.error ? r.error : "removed" in r ? `Removed ${r.removed} and kept them out of future NeoVitale syncs.` : `${r.allowed} item(s) will be added again at the next sync.`);
    setSel(new Set());
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">NeoVitale removals</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Products deleted in Admin are remembered: the NeoVitale sync never adds them back. Below: what the last sync added (tick any you had removed before and remove them again), and everything currently kept out.</p>
      </div>
      {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</p>}

      <section className="rounded-xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-line text-sm"><button onClick={() => setAll(false)} className={`px-3 py-1.5 ${!all ? "bg-ink text-white" : ""}`}>Last sync</button><button onClick={() => setAll(true)} className={`px-3 py-1.5 ${all ? "bg-ink text-white" : ""}`}>All NeoVitale products</button></div>
          <h2 className="font-semibold">{all ? "NeoVitale products in the shop" : "Added by the last sync"}{!all && d?.added.at && <span className="ms-2 text-xs font-normal text-muted">{new Date(d.added.at).toLocaleString("en-GB", { timeZone: "Asia/Beirut" })}</span>}</h2>
          <span className="text-xs text-muted">{d ? `${d.added.items.length} products` : "Loading…"}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="ms-auto rounded-lg border border-line px-3 py-1.5 text-sm" />
          <button onClick={() => setSel(new Set(items.map((x) => x.id)))} className="rounded-lg border border-line px-3 py-1.5 text-sm">Select all shown</button>
          <button onClick={() => setSel(new Set())} className="rounded-lg border border-line px-3 py-1.5 text-sm">Clear</button>
          <button disabled={!sel.size || busy} onClick={() => post({ remove: [...sel] }, `Remove ${sel.size} product(s) from the shop and keep them out of future NeoVitale syncs?`)} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">Remove {sel.size || ""} and keep out</button>
        </div>
        <div className="mt-3 max-h-[60vh] divide-y divide-line overflow-y-auto">
          {items.slice(0, 600).map((x) => (
            <label key={x.id} className="flex cursor-pointer items-center gap-3 py-2 text-sm">
              <input type="checkbox" checked={sel.has(x.id)} onChange={() => toggle(x.id)} />
              {x.image ? <img src={x.image} alt="" className="h-10 w-10 rounded object-contain" /> : <span className="h-10 w-10 rounded bg-neutral-100" />}
              <span className="flex-1">{x.label}</span>
              <span className="text-muted">${x.price.toFixed(2)}{!x.inStock && " · sold out"}</span>
            </label>
          ))}
          {d && !items.length && <p className="py-4 text-sm text-muted">Nothing here.</p>}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-4">
        <h2 className="font-semibold">Kept out of NeoVitale syncs <span className="text-xs font-normal text-muted">{d?.excluded.length ?? 0}</span></h2>
        <div className="mt-3 max-h-[40vh] divide-y divide-line overflow-y-auto">
          {d?.excluded.map((x) => (
            <div key={x.vid} className="flex items-center gap-3 py-2 text-sm">
              <span className="flex-1">{x.label}</span>
              <button disabled={busy} onClick={() => post({ allow: [x.vid] }, `Allow “${x.label}” again? It will be added back at the next NeoVitale sync.`)} className="text-xs underline">Allow again</button>
            </div>
          ))}
          {d && !d.excluded.length && <p className="py-4 text-sm text-muted">Nothing excluded yet.</p>}
        </div>
      </section>
    </div>
  );
}
