"use client";

import { useMemo, useState } from "react";
import { imgUrl } from "@/lib/img";
import type { MetaPolicy } from "@/lib/meta-policy-rules";
import type { ExcludedRow } from "@/lib/meta-policy";
import { Card, Header, Toggle, useSaver } from "./fields";

type Rule = { key: string; label: string; why: string; borderline: boolean };

const slugOf = (s: string) => s.trim().replace(/^https?:\/\/[^/]+/i, "").replace(/^\/?products\//, "").replace(/[/?#].*$/, "").trim();

export function MetaPolicyEditor({ initial, rules, rows, covered, sent }: { initial: MetaPolicy; rules: Rule[]; rows: ExcludedRow[]; covered: ExcludedRow[]; sent: number }) {
  const [v, setV] = useState(initial);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<string>("out");
  const [limit, setLimit] = useState(150);
  const [add, setAdd] = useState("");
  const saver = useSaver("/api/admin/meta-policy/");
  const edit = (next: MetaPolicy) => (saver.touch(), setV(next));

  const isOut = (r: ExcludedRow) => !v.allow.includes(r.slug) && (v.block.includes(r.slug) || (r.rule !== "manual" && !v.off.includes(r.rule)));
  const outCount = covered.filter(isOut).length;
  const perRule = useMemo(() => { const m = new Map<string, number>(); for (const r of covered) m.set(r.rule, (m.get(r.rule) ?? 0) + 1); return m; }, [covered]);
  const list = covered.filter((r) => {
    if (only === "out" && !isOut(r)) return false;
    if (only === "through" && isOut(r)) return false;
    if (only !== "out" && only !== "through" && only !== "all" && r.rule !== only) return false;
    const t = q.trim().toLowerCase();
    return !t || `${r.brand} ${r.name} ${r.match}`.toLowerCase().includes(t);
  });
  const letThrough = (slug: string) => edit({ ...v, allow: [...v.allow.filter((s) => s !== slug), slug], block: v.block.filter((s) => s !== slug) });
  const keepOut = (slug: string) => edit({ ...v, allow: v.allow.filter((s) => s !== slug), block: covered.some((r) => r.slug === slug && r.rule !== "manual" && !v.off.includes(r.rule)) ? v.block.filter((s) => s !== slug) : [...v.block.filter((s) => s !== slug), slug] });

  return (
    <div>
      <Header
        title="Meta catalog exclusions"
        sub={`Products kept out of the catalog that Facebook, Instagram and WhatsApp read, because Meta's commerce rules don't allow them. The website is not affected: these products stay on sale in the shop. Changes reach Meta at its next catalog fetch.`}
        saver={saver}
        onSave={() => saver.save(v)}
      />
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Products kept out of Meta" value={outCount} tone="sale" />
          <Stat label="Products sent to Meta" value={sent} />
          <Stat label="Let through or kept out by hand" value={v.allow.length + v.block.length} />
        </div>

        <Card title="Rules" sub="Switch a rule off to send everything it covers to Meta again. Products Meta rejects can get the whole catalog restricted, so only switch a rule off if Meta has approved those products for you.">
          <div className="grid gap-3 md:grid-cols-2">
            {rules.map((r) => {
              const on = !v.off.includes(r.key);
              return (
                <div key={r.key} className={`rounded-xl border p-4 ${on ? "border-line" : "border-dashed border-amber-400 bg-amber-50/50"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{r.label}{r.borderline && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">borderline</span>}</p>
                      <p className="mt-1 text-xs text-muted">{r.why}</p>
                    </div>
                    <Toggle label="" checked={on} onChange={(x) => edit({ ...v, off: x ? v.off.filter((k) => k !== r.key) : [...v.off, r.key] })} />
                  </div>
                  <button type="button" onClick={() => (setOnly(r.key), setLimit(150))} className={`mt-2 text-xs font-semibold ${on ? "text-sale" : "text-amber-800"}`}>
                    {(perRule.get(r.key) ?? 0).toLocaleString("en-US")} products · {on ? "kept out" : "sent to Meta (rule off)"} · show
                  </button>
                </div>
              );
            })}
          </div>
        </Card>

        <Card title="Keep a product out by hand" sub="Paste a product link or its web address name (e.g. https://www.shopsuperyou.com/products/… ). Use this for anything Meta rejects that the rules don't catch.">
          <div className="flex flex-wrap gap-2">
            <input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Product link" className="w-full max-w-lg rounded-lg border border-line px-3 py-2 text-sm" />
            <button type="button" onClick={() => { const s = slugOf(add); if (s) { edit({ ...v, allow: v.allow.filter((x) => x !== s), block: [...v.block.filter((x) => x !== s), s] }); setAdd(""); } }} className="rounded-lg bg-ink px-4 py-2 text-sm text-white">Keep out of Meta</button>
          </div>
          {v.block.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {v.block.map((s) => <li key={s} className="flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs text-sale">{covered.find((r) => r.slug === s)?.name ?? s}<button type="button" aria-label="Send to Meta again" onClick={() => edit({ ...v, block: v.block.filter((x) => x !== s) })} className="font-bold">×</button></li>)}
            </ul>
          )}
        </Card>

        <Card title={`Products (${list.length.toLocaleString("en-US")})`}>
          <div className="mb-3 flex flex-wrap gap-2">
            <input value={q} onChange={(e) => (setQ(e.target.value), setLimit(150))} placeholder="Search brand, product or reason" className="w-64 rounded-lg border border-line px-3 py-2 text-sm" />
            <select value={only} onChange={(e) => (setOnly(e.target.value), setLimit(150))} className="rounded-lg border border-line px-3 py-2 text-sm">
              <option value="out">Kept out of Meta</option>
              <option value="through">Sent to Meta anyway</option>
              <option value="all">Everything the rules cover</option>
              {rules.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              <option value="manual">Kept out by hand</option>
            </select>
          </div>
          <ul className="divide-y divide-line">
            {list.slice(0, limit).map((r) => {
              const out = isOut(r);
              return (
                <li key={r.slug} className="flex items-center gap-3 py-2">
                  {r.image ? <img src={imgUrl(r.image, 80)} alt="" className="h-10 w-10 rounded object-contain" /> : <span className="h-10 w-10 rounded bg-line" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm"><span className="font-semibold">{r.brand}</span> {r.name}{r.variants > 1 && <span className="text-muted"> · {r.variants} sizes/shades</span>}</p>
                    <p className="text-xs text-muted">{rules.find((x) => x.key === r.rule)?.label ?? "Kept out by hand"} · matched “{r.match}”{!r.inStock && " · out of stock"}</p>
                  </div>
                  <span className={`text-xs font-semibold ${out ? "text-sale" : "text-green-700"}`}>{out ? "Kept out" : "Sent to Meta"}</span>
                  {out
                    ? <button type="button" onClick={() => letThrough(r.slug)} className="rounded-lg border border-line px-3 py-1 text-xs">Send anyway</button>
                    : <button type="button" onClick={() => keepOut(r.slug)} className="rounded-lg border border-line px-3 py-1 text-xs">Keep out</button>}
                </li>
              );
            })}
          </ul>
          {list.length > limit && <button type="button" onClick={() => setLimit(limit + 300)} className="mt-3 text-sm font-semibold text-brand-600">Show more ({(list.length - limit).toLocaleString("en-US")} left)</button>}
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "sale" }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm">
      <p className={`text-2xl font-semibold ${tone === "sale" ? "text-sale" : ""}`}>{value.toLocaleString("en-US")}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
