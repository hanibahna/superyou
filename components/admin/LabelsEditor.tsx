"use client";

import { useMemo, useState } from "react";
import { imgUrl } from "@/lib/img";
import { CORNERS, SCOPES, labelApplies, resolveLabels, type Corner, type LabelRule, type LabelScope, type Labels } from "@/lib/labels";
import { Card, Header, Toggle, move, useSaver } from "./fields";

type Row = [sku: string, slug: string, brand: string, name: string, category: string, tags: string, collections: string];

const POS: Record<Corner, string> = { tl: "left-2 top-2", tr: "right-2 top-2", bl: "left-2 bottom-2", br: "right-2 bottom-2" };
const SAMPLE_PCT = 20;
/** ISO → the value a datetime-local field shows (local time). */
const local = (iso: string) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

const blank = (n: number): LabelRule => ({
  id: `l${Date.now().toString(36)}${n}`, name: "New label", enabled: true, kind: "text", text: "NEW", corner: "tl",
  bg: "#111111", fg: "#ffffff", shape: "square", scope: "all", values: [], minPct: 0, startsAt: "", endsAt: "",
});

export function LabelsEditor({ initial, brands, categories, collections, tags, products, sample }: {
  initial: Labels;
  brands: string[];
  categories: { slug: string; name: string }[];
  collections: string[];
  tags: string[];
  products: Row[];
  sample: { image: string; name: string; brand: string } | null;
}) {
  const [v, setV] = useState<Labels>(initial);
  const [open, setOpen] = useState<string | null>(initial.rules[0]?.id ?? null);
  const saver = useSaver("/api/admin/labels/");
  const set = (next: Labels) => (saver.touch(), setV(next));
  const up = (id: string, patch: Partial<LabelRule>) => set({ ...v, rules: v.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  // How many shop products each rule reaches (live, as you type).
  const rows = useMemo(() => products.map(([sku, slug, brand, name, category, t, c]) => ({ id: sku, sku, slug, brand, name, category, tags: t ? t.split(",") : [], collections: c ? c.split("|") : [] })), [products]);
  const counts = useMemo(() => Object.fromEntries(v.rules.map((r) => [r.id, rows.reduce((n, p) => n + (labelApplies({ ...r, enabled: true, startsAt: "", endsAt: "" }, p) ? 1 : 0), 0)])), [v.rules, rows]);

  const preview = resolveLabels(v.rules.filter((r) => r.enabled).map((r) => r.id), v.rules.filter((r) => r.enabled), SAMPLE_PCT);

  return (
    <div>
      <Header
        title="Product labels"
        sub="Stickers on product photos, up to 4 per photo (one per corner), on product cards and the product page. A discount label follows the sale; other labels show the words you type. When two labels want the same corner, the one higher in the list wins."
        saver={saver}
        onSave={() => saver.save(v)}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4">
          <Card>
            <Toggle label="Show product labels in the shop" checked={v.enabled} onChange={(enabled) => set({ ...v, enabled })} />
          </Card>
          {v.rules.map((r, i) => (
            <section key={r.id} className={`rounded-xl bg-white shadow-sm ${r.enabled ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-center gap-3 p-4">
                <Chip r={r} />
                <button onClick={() => setOpen(open === r.id ? null : r.id)} className="min-w-0 flex-1 text-start">
                  <p className="truncate font-semibold">{r.name || "Label"}</p>
                  <p className="text-xs text-muted">
                    {CORNERS.find((c) => c.id === r.corner)?.label} · {r.kind === "discount" ? `on sale items${r.minPct ? ` from ${r.minPct}% off` : ""}` : "always"} · {SCOPES.find((s) => s.id === r.scope)?.label}
                    {r.scope !== "all" && r.values.length ? `: ${r.values.slice(0, 3).join(", ")}${r.values.length > 3 ? ` +${r.values.length - 3}` : ""}` : ""} · {counts[r.id] ?? 0} products
                  </p>
                </button>
                <div className="flex items-center gap-1 text-sm">
                  <button onClick={() => set({ ...v, rules: move(v.rules, i, -1) })} disabled={i === 0} className="rounded border border-line px-2 py-1 disabled:opacity-30" aria-label="Move up">↑</button>
                  <button onClick={() => set({ ...v, rules: move(v.rules, i, 1) })} disabled={i === v.rules.length - 1} className="rounded border border-line px-2 py-1 disabled:opacity-30" aria-label="Move down">↓</button>
                  <Toggle label="" checked={r.enabled} onChange={(enabled) => up(r.id, { enabled })} />
                </div>
              </div>
              {open === r.id && <RuleForm r={r} up={(p) => up(r.id, p)} remove={() => set({ ...v, rules: v.rules.filter((x) => x.id !== r.id) })} brands={brands} categories={categories} collections={collections} tags={tags} rows={rows} />}
            </section>
          ))}
          <button onClick={() => { const n = blank(v.rules.length); set({ ...v, rules: [...v.rules, n] }); setOpen(n.id); }} className="w-full rounded-xl border-2 border-dashed border-line py-3 text-sm font-semibold text-muted hover:border-brand-500 hover:text-brand-600">
            + Add a label
          </button>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card title="Preview" sub={`All switched-on labels together, as on a product ${SAMPLE_PCT}% off. In the shop each product shows only the labels that apply to it.`}>
            <div className="rounded-xl border border-line bg-white p-3">
              <div className="relative overflow-hidden rounded-lg bg-[var(--frame-bg,#fff)]">
                {sample ? <img src={imgUrl(sample.image, 480)} alt="" className="aspect-square w-full object-contain" /> : <div className="aspect-square w-full bg-[#f5f5f5]" />}
                {preview.map((l) => (
                  <span key={l.id} className={`absolute font-bold leading-none tracking-wide ${POS[l.corner]} ${l.shape === "pill" ? "rounded-full" : "rounded-[3px]"} px-2 py-1 text-[11px]`} style={{ background: l.bg, color: l.fg }}>
                    {l.text}
                  </span>
                ))}
              </div>
              <p className="mt-2 truncate text-xs font-semibold uppercase text-muted">{sample?.brand ?? "Brand"}</p>
              <p className="truncate text-sm">{sample?.name ?? "Product name"}</p>
            </div>
            {!v.enabled && <p className="mt-2 text-xs text-sale">Labels are switched off for the shop.</p>}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Chip({ r }: { r: LabelRule }) {
  return (
    <span className={`inline-block shrink-0 px-2 py-1 text-[11px] font-bold leading-none ${r.shape === "pill" ? "rounded-full" : "rounded-[3px]"}`} style={{ background: r.bg, color: r.fg }}>
      {r.kind === "discount" ? r.text.replace("{pct}", String(SAMPLE_PCT)) : r.text || "…"}
    </span>
  );
}

type RowP = { id: string; sku: string; slug: string; brand: string; name: string; category: string; tags: string[]; collections: string[] };

function RuleForm({ r, up, remove, brands, categories, collections, tags, rows }: {
  r: LabelRule; up: (p: Partial<LabelRule>) => void; remove: () => void;
  brands: string[]; categories: { slug: string; name: string }[]; collections: string[]; tags: string[]; rows: RowP[];
}) {
  const options: Record<LabelScope, string[]> = {
    all: [],
    brand: brands,
    line: [],
    category: categories.map((c) => c.slug),
    collection: collections,
    tag: tags,
    product: [],
  };
  const scope = SCOPES.find((s) => s.id === r.scope)!;
  return (
    <div className="grid gap-4 border-t border-line p-4 md:grid-cols-2">
      <label className="block text-sm"><span className="mb-1 block font-medium">Name (admin only)</span>
        <input value={r.name} onChange={(e) => up({ name: e.target.value })} className="w-full rounded-lg border border-line px-3 py-2" />
      </label>
      <div className="text-sm">
        <span className="mb-1 block font-medium">Type</span>
        <div className="flex gap-2">
          {([["discount", "Discount (follows the sale)"], ["text", "Words (NEW, Gift idea…)"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => up({ kind: k, text: k === "discount" ? (r.text.includes("{pct}") ? r.text : "-{pct}%") : r.text.includes("{pct}") ? "NEW" : r.text })} className={`flex-1 rounded-lg border px-3 py-2 ${r.kind === k ? "border-brand-500 bg-brand-50 font-semibold" : "border-line"}`}>{l}</button>
          ))}
        </div>
      </div>
      <label className="block text-sm"><span className="mb-1 block font-medium">Words on the label</span>
        <input value={r.text} maxLength={24} onChange={(e) => up({ text: e.target.value })} className="w-full rounded-lg border border-line px-3 py-2" />
        <span className="mt-1 block text-xs text-muted">{r.kind === "discount" ? "{pct} becomes the % off, e.g. -{pct}% → -20%. Shown only when the product is on sale." : "Up to 24 characters. Translated automatically on the Arabic and French shop."}</span>
      </label>
      {r.kind === "discount" ? (
        <label className="block text-sm"><span className="mb-1 block font-medium">Only from this % off</span>
          <input type="number" min={0} max={95} value={r.minPct} onChange={(e) => up({ minPct: Math.max(0, Math.min(95, Number(e.target.value) || 0)) })} className="w-full rounded-lg border border-line px-3 py-2" />
        </label>
      ) : <div />}
      <div className="text-sm">
        <span className="mb-1 block font-medium">Corner</span>
        <div className="grid w-40 grid-cols-2 gap-1 rounded-lg border border-line p-1">
          {CORNERS.map((c) => (
            <button key={c.id} onClick={() => up({ corner: c.id })} title={c.label} className={`h-12 rounded ${r.corner === c.id ? "bg-brand-500 text-white" : "bg-[#f5f6f5] text-muted hover:bg-brand-50"} text-[11px] font-semibold`}>{c.label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 text-sm">
        <label className="block"><span className="mb-1 block font-medium">Background</span><input type="color" value={r.bg} onChange={(e) => up({ bg: e.target.value })} className="h-10 w-full cursor-pointer rounded border border-line" /></label>
        <label className="block"><span className="mb-1 block font-medium">Text</span><input type="color" value={r.fg} onChange={(e) => up({ fg: e.target.value })} className="h-10 w-full cursor-pointer rounded border border-line" /></label>
        <label className="block"><span className="mb-1 block font-medium">Shape</span>
          <select value={r.shape} onChange={(e) => up({ shape: e.target.value as LabelRule["shape"] })} className="h-10 w-full rounded border border-line px-2"><option value="square">Square</option><option value="pill">Round</option></select>
        </label>
      </div>
      <div className="md:col-span-2">
        <span className="mb-1 block text-sm font-medium">Applies to</span>
        <div className="flex flex-wrap gap-2">
          {SCOPES.map((s) => (
            <button key={s.id} onClick={() => up({ scope: s.id, values: s.id === r.scope ? r.values : [] })} className={`rounded-full border px-3 py-1.5 text-sm ${r.scope === s.id ? "border-brand-500 bg-brand-50 font-semibold" : "border-line"}`}>{s.label}</button>
          ))}
        </div>
        {r.scope !== "all" && <Values r={r} up={up} hint={scope.hint} options={options[r.scope]} rows={rows} brands={brands} categories={categories} />}
      </div>
      <label className="block text-sm"><span className="mb-1 block font-medium">From (optional)</span>
        <input type="datetime-local" value={local(r.startsAt)} onChange={(e) => up({ startsAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} className="w-full rounded-lg border border-line px-3 py-2" />
      </label>
      <label className="block text-sm"><span className="mb-1 block font-medium">Until (optional)</span>
        <input type="datetime-local" value={local(r.endsAt)} onChange={(e) => up({ endsAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} className="w-full rounded-lg border border-line px-3 py-2" />
      </label>
      <div className="md:col-span-2">
        <button onClick={() => { if (confirm(`Delete the label "${r.name}"?`)) remove(); }} className="text-sm text-sale hover:underline">Delete this label</button>
      </div>
    </div>
  );
}

function Values({ r, up, hint, options, rows, brands, categories }: {
  r: LabelRule; up: (p: Partial<LabelRule>) => void; hint: string; options: string[]; rows: RowP[]; brands: string[]; categories: { slug: string; name: string }[];
}) {
  const [q, setQ] = useState("");
  const [lineBrand, setLineBrand] = useState(brands[0] ?? "");
  const add = (x: string) => { const t = x.trim(); if (t && !r.values.some((y) => y.toLowerCase() === t.toLowerCase())) up({ values: [...r.values, t] }); setQ(""); };
  const ql = q.trim().toLowerCase();
  const name = (x: string) => (r.scope === "category" ? categories.find((c) => c.slug === x)?.name ?? x : x);
  const matches =
    r.scope === "product"
      ? ql.length < 2 ? [] : rows.filter((p) => `${p.brand} ${p.name} ${p.sku}`.toLowerCase().includes(ql)).slice(0, 8).map((p) => ({ value: p.sku || p.slug, label: `${p.brand} · ${p.name}` }))
      : r.scope === "line" ? []
      : options.filter((o) => !r.values.includes(o) && (!ql || name(o).toLowerCase().includes(ql))).slice(0, 12).map((o) => ({ value: o, label: name(o) }));
  return (
    <div className="mt-3 rounded-lg bg-[#f5f6f5] p-3">
      <div className="mb-2 flex flex-wrap gap-1.5">
        {r.values.map((x) => (
          <span key={x} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs shadow-sm">
            {r.scope === "product" ? (rows.find((p) => p.sku === x || p.slug === x)?.name ?? x) : name(x)}
            <button onClick={() => up({ values: r.values.filter((y) => y !== x) })} aria-label="Remove" className="text-muted hover:text-sale">×</button>
          </span>
        ))}
        {!r.values.length && <span className="text-xs text-muted">Nothing chosen yet: this label shows on no product.</span>}
      </div>
      {r.scope === "line" ? (
        <form onSubmit={(e) => { e.preventDefault(); if (lineBrand && q.trim()) add(`${lineBrand}: ${q.trim()}`); }} className="flex flex-wrap gap-2">
          <select value={lineBrand} onChange={(e) => setLineBrand(e.target.value)} className="rounded-lg border border-line px-2 py-2 text-sm">{brands.map((b) => <option key={b}>{b}</option>)}</select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Words in the name, e.g. Effaclar" className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm" />
          <button className="rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white">Add line</button>
          <p className="w-full text-xs text-muted">{hint}. A product is in the line when it is from that brand and has all those words in its name.</p>
        </form>
      ) : (
        <>
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (matches[0]) add(matches[0].value); } }} placeholder={`Search: ${hint}`} className="w-full rounded-lg border border-line px-3 py-2 text-sm" />
          {matches.length > 0 && (
            <div className="mt-1 max-h-56 overflow-auto rounded-lg border border-line bg-white">
              {matches.map((m) => <button key={m.value} onClick={() => add(m.value)} className="block w-full truncate px-3 py-1.5 text-start text-sm hover:bg-brand-50">{m.label}</button>)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
