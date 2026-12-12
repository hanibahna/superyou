"use client";

import { useEffect, useState } from "react";

// Admin → Products → Descriptions: Claude drafts, a person approves. Nothing reaches the site until approved.
type Draft = { description: string; howToUse: string; at: string; note?: string };
type Item = { id: string; ids?: string[]; brand: string; name: string; sold: number; current: string; draft: Draft | null };

export function DescriptionsAdmin() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [edits, setEdits] = useState<Record<string, { description: string; howToUse: string }>>({});
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  // Second pass (after the first 200): one text per product shared by its shades/sizes, products with no text first.
  const [mode, setMode] = useState<"best" | "empty" | "all" | "stock">("stock");
  const q = mode === "best" ? "" : `?grouped=1&limit=500${mode === "empty" ? "&mode=empty" : mode === "stock" ? "&stock=1&src=neo" : ""}`;
  const load = () => fetch(`/api/admin/descriptions/${q}`, { cache: "no-store" }).then((r) => r.json()).then((d) => setItems(d.items ?? []));
  useEffect(() => { setItems(null); load(); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const post = async (body: object) => {
    const r = await fetch("/api/admin/descriptions/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ error: "Failed" }));
    if (r.error) throw new Error(r.error);
    return r;
  };
  const val = (it: Item) => edits[it.id] ?? { description: it.draft?.description ?? "", howToUse: it.draft?.howToUse ?? "" };
  const pending = (items ?? []).filter((i) => !i.draft);
  const drafted = (items ?? []).filter((i) => i.draft);

  const writeNext = async (n = 10, rounds = 1) => {
    setBusy("write");
    try {
      let total = 0;
      for (let r = 0; r < rounds; r++) {
        const ids = (items ?? []).filter((i) => !i.draft).slice(r * n, r * n + n).map((i) => i.id);
        if (!ids.length) break;
        setMsg(`Writing drafts ${r * n + 1}–${r * n + ids.length}…`);
        total += (await post({ write: ids, shared: mode !== "best" })).written ?? 0;
      }
      setMsg(`${total} drafts written. Read each one, edit if needed, then approve.`);
      await load();
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(""); }
  };
  const approve = async (list: Item[]) => {
    if (!list.length || !window.confirm(`Put ${list.length} description${list.length > 1 ? "s" : ""} on the product page${list.length > 1 ? "s" : ""} now?`)) return;
    setBusy("approve");
    try {
      const r = await post({ approve: list.map((i) => ({ id: i.id, ids: i.ids, ...val(i) })) });
      setMsg(`${r.approved} description${r.approved === 1 ? "" : "s"} now live.`);
      await load();
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(""); }
  };
  const discard = async (it: Item) => { await post({ discard: [it.id] }).catch(() => null); load(); };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Product descriptions</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">Best sellers with a thin description, most sold first. Claude writes a draft (what it is, who it suits, how to use) using only what it is sure about, with no medical claims. Nothing goes on the site until you approve it; approved text stays even when a supplier sync runs.</p>
      </div>
      {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</p>}
      <div className="flex flex-wrap gap-2">
        <select value={mode} onChange={(e) => setMode(e.target.value as "best" | "empty" | "all" | "stock")} className="rounded-lg border border-line px-3 py-2 text-sm">
          <option value="stock">NeoVitale catalogue, in stock, thin text (exclusions left out)</option>
          <option value="empty">Products with no description (one text per product)</option>
          <option value="all">All products with thin text (one text per product)</option>
          <option value="best">Best sellers, each listing separately</option>
        </select>
        <button disabled={!!busy || !pending.length} onClick={() => writeNext(10, 1)} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy === "write" ? "Writing…" : "Write the next 10 drafts"}</button>
        <button disabled={!!busy || !pending.length} onClick={() => writeNext(10, 5)} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold disabled:opacity-40">Write the next 50</button>
        <button disabled={!!busy || !drafted.length} onClick={() => approve(drafted.filter((i) => i.draft?.note !== "check"))} className="rounded-lg border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-700 disabled:opacity-40">Approve all drafts not flagged</button>
        <button disabled={!!busy || !drafted.length} onClick={() => approve(drafted)} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Approve all {drafted.length || ""} drafts</button>
        <span className="self-center text-sm text-muted">{items ? `${drafted.length} drafts to review · ${pending.length} still to write` : "Loading…"}</span>
      </div>
      <div className="space-y-4">
        {drafted.map((it) => {
          const v = val(it);
          return (
            <div key={it.id} className="rounded-xl border border-line bg-white p-4">
              <div className="flex flex-wrap items-baseline gap-2">
                <p className="font-semibold">{it.brand} · {it.name}</p>
                {it.sold > 0 && <span className="text-xs text-muted">{it.sold} sold</span>}
                {it.draft?.note === "check" && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Claude didn't know this product well: check carefully</span>}
              </div>
              {it.current && <p className="mt-2 text-xs text-muted"><b>Now:</b> {it.current}</p>}
              <label className="mt-3 block text-xs font-semibold text-muted">Description
                <textarea value={v.description} onChange={(e) => setEdits((x) => ({ ...x, [it.id]: { ...v, description: e.target.value } }))} rows={6} className="mt-1 w-full rounded-lg border border-line p-2 text-sm font-normal text-ink" />
              </label>
              <label className="mt-2 block text-xs font-semibold text-muted">How to use
                <textarea value={v.howToUse} onChange={(e) => setEdits((x) => ({ ...x, [it.id]: { ...v, howToUse: e.target.value } }))} rows={2} className="mt-1 w-full rounded-lg border border-line p-2 text-sm font-normal text-ink" />
              </label>
              <div className="mt-2 flex gap-2">
                <button disabled={!!busy} onClick={() => approve([it])} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white">Approve</button>
                <button disabled={!!busy} onClick={() => discard(it)} className="rounded-lg border border-line px-3 py-1.5 text-sm">Discard draft</button>
              </div>
            </div>
          );
        })}
        {items && !drafted.length && <p className="text-sm text-muted">No drafts yet: press "Write the next 10 drafts".</p>}
      </div>
    </div>
  );
}
