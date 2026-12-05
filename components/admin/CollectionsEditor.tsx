"use client";

import { useEffect, useState } from "react";
import type { Collection, Collections } from "@/lib/site";
import { Area, Card, Header, ListInput, MediaField, Text, Toggle, useSaver } from "./fields";

export function CollectionsEditor({ initial, counts }: { initial: Collections; counts: Record<string, number> }) {
  const [c, setC] = useState<Collections>(initial);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [newKey, setNewKey] = useState("");
  // /admin/collections/?open=<key> opens that collection with its products.
  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get("open");
    if (k && initial.items.some((x) => x.key === k)) (setOpen(k), setQ(k));
  }, [initial.items]);
  const saver = useSaver("/api/admin/collections/");
  const up = (key: string, patch: Partial<Collection>) => (saver.touch(), setC({ items: c.items.map((x) => (x.key === key ? { ...x, ...patch } : x)) }));
  const shown = c.items.filter((x) => !q || `${x.title} ${x.key}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <Header title="Collections" sub="Curated product groups at /collections/… — used by menus, banners and links" saver={saver} onSave={() => saver.save(c)} />
      <Card
        title={`${c.items.length.toLocaleString("en-US")} collections`}
        sub="Products join a collection when imported into it, when they match its brands, or when they match its search words."
        actions={<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a collection…" className="w-56 rounded-lg border border-line px-3 py-1.5 text-sm" />}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const key = newKey.trim().toLowerCase().replace(/[^a-z0-9/_-]+/g, "-");
            if (!key || c.items.some((x) => x.key === key)) return;
            saver.touch();
            setC({ items: [{ key, title: newKey.trim(), description: "", image: "", rule: "", brands: [], hidden: false }, ...c.items] });
            setOpen(key);
            setNewKey("");
          }}
          className="mb-4 flex gap-2"
        >
          <input value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="New collection name, e.g. Summer essentials" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" />
          <button className="rounded-lg bg-ink px-4 text-sm text-white">+ Create</button>
        </form>
        <ul className="divide-y divide-line">
          {shown.slice(0, 300).map((x) => (
            <li key={x.key}>
              <div className="flex items-center gap-3 py-2 text-sm">
                <button onClick={() => setOpen(open === x.key ? null : x.key)} className="min-w-0 flex-1 text-left">
                  <b>{x.title}</b> <span className="font-mono text-xs text-muted">/collections/{x.key}/</span>
                </button>
                <span className="w-24 text-right text-xs text-muted">{(counts[x.key.toLowerCase()] ?? 0).toLocaleString("en-US")} tagged{x.rule || x.brands.length ? " + rules" : ""}</span>
                <a href={`/collections/${x.key}/`} target="_blank" className="text-brand-600">View ↗</a>
              </div>
              {open === x.key && (
                <div className="mb-3 grid gap-3 rounded-lg bg-[#fafafa] p-4 md:grid-cols-2">
                  <Text label="Title" value={x.title} onChange={(title) => up(x.key, { title })} />
                  <Toggle label="Hidden (page returns 404)" checked={x.hidden} onChange={(hidden) => up(x.key, { hidden })} />
                  <Area label="Intro text" value={x.description} onChange={(description) => up(x.key, { description })} />
                  <MediaField label="Banner picture" value={x.image} onChange={(image) => up(x.key, { image })} />
                  <ListInput label="Also include all products of these brands" value={x.brands} onChange={(brands) => up(x.key, { brands })} />
                  <Text label="Also include products matching these search words" value={x.rule} onChange={(rule) => up(x.key, { rule })} placeholder="e.g. vitamin c serum" />
                  <CollectionProducts colKey={x.key} />
                  <button onClick={() => window.confirm("Delete this collection?") && (saver.touch(), setC({ items: c.items.filter((y) => y.key !== x.key) }))} className="w-fit text-sm text-sale">Delete collection</button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {shown.length > 300 && <p className="mt-2 text-xs text-muted">Showing 300 of {shown.length} — use the search box.</p>}
      </Card>
    </div>
  );
}

type Row = { id: string; sku: string; name: string; brand: string; price: number; inStock: boolean; status: string; image: string; category: string };

/** The products tagged into a collection: remove any, or search the catalog and add more. Saves straight away. */
function CollectionProducts({ colKey }: { colKey: string }) {
  const [data, setData] = useState<{ total: number; inStock: number; members: Row[] } | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Row[]>([]);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState("");
  const load = async (search = "") => {
    const r = await fetch(`/api/admin/collections/members/?key=${encodeURIComponent(colKey)}${search ? `&q=${encodeURIComponent(search)}` : ""}`, { cache: "no-store" }).then((x) => x.json());
    setData(r);
    setFound(r.found ?? []);
  };
  useEffect(() => { load(); }, [colKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = async (id: string, add: boolean) => {
    setBusy(id);
    await fetch("/api/admin/collections/members/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: colKey, [add ? "add" : "remove"]: [id] }) });
    await load(q);
    setBusy("");
  };
  const shown = (data?.members ?? []).filter((m) => !filter || `${m.brand} ${m.name} ${m.sku}`.toLowerCase().includes(filter.toLowerCase()));
  const line = (m: Row, add: boolean) => (
    <li key={m.id} className="flex items-center gap-3 py-1.5 text-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {m.image ? <img src={m.image} alt="" className="h-9 w-9 shrink-0 rounded border border-line bg-white object-contain" /> : <span className="h-9 w-9 shrink-0 rounded border border-line bg-white" />}
      <span className="min-w-0 flex-1 truncate"><b>{m.brand}</b> {m.name} <span className="font-mono text-xs text-muted">{m.sku}</span></span>
      <span className="w-16 text-right text-xs">${m.price}</span>
      <span className={`w-20 text-right text-xs ${m.inStock ? "text-green-700" : "text-muted"}`}>{m.status === "draft" ? "draft" : m.inStock ? "in stock" : "out of stock"}</span>
      <button disabled={busy === m.id} onClick={() => change(m.id, add)} className={`w-20 rounded-md border px-2 py-1 text-xs ${add ? "border-ink bg-ink text-white" : "border-line text-sale"}`}>{busy === m.id ? "…" : add ? "+ Add" : "Remove"}</button>
    </li>
  );
  return (
    <div className="md:col-span-2 rounded-lg border border-line bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-sm">Products in this collection {data ? `(${data.total.toLocaleString("en-US")}, ${data.inStock.toLocaleString("en-US")} in stock)` : "…"}</b>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter this list…" className="w-56 rounded-lg border border-line px-3 py-1.5 text-sm" />
      </div>
      <p className="mt-1 text-xs text-muted">Changes save straight away. Only products in stock show on the website.</p>
      <ul className="mt-2 max-h-80 divide-y divide-line overflow-auto">{shown.slice(0, 400).map((m) => line(m, false))}</ul>
      {shown.length > 400 && <p className="mt-1 text-xs text-muted">Showing 400 of {shown.length}: use the filter.</p>}
      <form onSubmit={(e) => { e.preventDefault(); load(q); }} className="mt-3 flex gap-2 border-t border-line pt-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find products to add: name, brand or SKU" className="flex-1 rounded-lg border border-line px-3 py-2 text-sm" />
        <button className="rounded-lg bg-ink px-4 text-sm text-white">Search</button>
      </form>
      {found.length > 0 && <ul className="mt-2 max-h-64 divide-y divide-line overflow-auto">{found.map((m) => line(m, true))}</ul>}
    </div>
  );
}
