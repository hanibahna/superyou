"use client";

import { useEffect, useMemo, useState } from "react";
import type { ProductComparison } from "@/lib/price-report";

// Admin › Pricing › Price analysis: every product we sell against the shops the price check reads.
// Internal only (suppliers and costs appear here, never on the shop).
type Data = {
  products: ProductComparison[];
  shopStats: { shop: string; domain: string; codePct: number; supplier: boolean; n: number; cheaper: number; same: number; dearer: number; median: number | null; read: { products: number; matched: number; byBarcode: number; error?: string } | null }[];
  neo: string; days: number; at: string; lastCheck: string | null;
};
type Pos = "all" | ProductComparison["position"] | "compared";
type Sort = "gap-desc" | "gap-asc" | "shops" | "margin" | "name" | "price";

const money = (n?: number) => (n === undefined || n === null ? "–" : `$${n.toFixed(2)}`);
const pct = (n?: number) => (n === undefined ? "–" : `${n > 0 ? "+" : ""}${n.toFixed(1)}%`);
const ago = (iso: string) => { const h = (Date.now() - Date.parse(iso)) / 3600_000; return h < 1 ? "just now" : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`; };
const POS_LABEL: Record<ProductComparison["position"], string> = { cheapest: "We're cheaper", same: "Same price", dearer: "A shop is cheaper", "only-us": "Not found elsewhere" };
const POS_CLS: Record<ProductComparison["position"], string> = { cheapest: "bg-emerald-50 text-emerald-700", same: "bg-sky-50 text-sky-700", dearer: "bg-red-50 text-red-700", "only-us": "bg-neutral-100 text-neutral-600" };
const PAGE = 100;

export function PriceAnalysis() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [days, setDays] = useState(2);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<Pos>("compared");
  const [shop, setShop] = useState("");
  const [cat, setCat] = useState("");
  const [sort, setSort] = useState<Sort>("gap-desc");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);

  const load = async (d = days) => {
    setLoading(true); setErr("");
    try {
      const r = await fetch(`/api/admin/price-analysis?days=${d}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setData(await r.json());
    } catch (e) { setErr(String(e)); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cats = useMemo(() => [...new Set(data?.products.map((p) => p.category) ?? [])].sort(), [data]);
  const rows = useMemo(() => {
    if (!data) return [];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let list = data.products.filter((p) => {
      if (pos === "compared" && p.position === "only-us") return false;
      if (pos !== "all" && pos !== "compared" && p.position !== pos) return false;
      if (shop && !p.shops.some((s) => s.shop === shop)) return false;
      if (cat && p.category !== cat) return false;
      if (words.length) { const t = `${p.brand} ${p.name} ${p.size} ${p.id}`.toLowerCase(); if (!words.every((w) => t.includes(w))) return false; }
      return true;
    });
    const gapOf = (p: ProductComparison) => {
      if (!shop) return p.gapPct ?? -Infinity;
      const s = p.shops.find((x) => x.shop === shop);
      return s ? ((p.price - s.price) / s.price) * 100 : -Infinity;
    };
    const by: Record<Sort, (a: ProductComparison, b: ProductComparison) => number> = {
      "gap-desc": (a, b) => gapOf(b) - gapOf(a),
      "gap-asc": (a, b) => gapOf(a) - gapOf(b),
      shops: (a, b) => b.shops.length - a.shops.length,
      margin: (a, b) => (a.marginPct ?? 999) - (b.marginPct ?? 999),
      name: (a, b) => `${a.brand} ${a.name}`.localeCompare(`${b.brand} ${b.name}`),
      price: (a, b) => b.price - a.price,
    };
    list = [...list].sort(by[sort]);
    return list;
  }, [data, q, pos, shop, cat, sort]);
  useEffect(() => setPage(1), [q, pos, shop, cat, sort]);

  const sum = useMemo(() => {
    const c = { all: 0, cheapest: 0, same: 0, dearer: 0, "only-us": 0 };
    for (const p of data?.products ?? []) { c.all++; c[p.position]++; }
    return c;
  }, [data]);

  const exportCsv = () => {
    const cell = (v: unknown) => { const s = v === undefined || v === null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const shops = data?.shopStats.map((s) => s.shop) ?? [];
    const head = ["ID", "Brand", "Product", "Size", "Category", "Our price", "Regular", "Cost", "Margin %", "Lowest we can go", "Status", "Position", "Cheapest other shop", "Their price", "Gap %", ...shops];
    const lines = [head, ...rows.map((p) => [p.id, p.brand, p.name, p.size, p.category, p.price, p.regular, p.cost, p.marginPct, p.floor, p.status, POS_LABEL[p.position], p.best?.shop, p.best?.price, p.gapPct, ...shops.map((s) => p.shops.find((x) => x.shop === s)?.price ?? "")])];
    const blob = new Blob(["﻿" + lines.map((l) => l.map(cell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `price-analysis-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };

  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Price analysis vs other shops</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">Every product we sell, against the shelf prices the listed shops show (promo codes and delivery not included). Internal only: suppliers and costs appear here, never on the shop.</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={days} onChange={(e) => { const d = Number(e.target.value); setDays(d); load(d); }} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
            <option value={2}>Prices seen in the last 2 days</option>
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
          </select>
          <button onClick={() => load()} disabled={loading} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">{loading ? "Loading…" : "Refresh"}</button>
          <button onClick={exportCsv} disabled={!rows.length} className="rounded-lg bg-ink px-3 py-2 text-sm text-white disabled:opacity-40">Export CSV</button>
        </div>
      </div>

      {err && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Couldn&apos;t load the analysis: {err}</p>}
      {!data && !err && <p className="text-sm text-muted">Reading every shop&apos;s prices… this can take up to a minute.</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {([["all", "Products we sell"], ["cheapest", "We're cheaper"], ["same", "Same price"], ["dearer", "A shop is cheaper"], ["only-us", "Not found elsewhere"]] as const).map(([k, label]) => (
              <button key={k} onClick={() => setPos(k === "all" ? "all" : k)} className={`rounded-xl border p-3 text-left ${pos === k ? "border-ink" : "border-line"} bg-white`}>
                <p className="text-xs text-muted">{label}</p>
                <p className="text-2xl font-semibold">{sum[k].toLocaleString()}</p>
                {k !== "all" && sum.all > 0 && <p className="text-[11px] text-muted">{Math.round((sum[k] / sum.all) * 100)}%</p>}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs text-muted">
                <tr><th className="px-3 py-2">Shop</th><th className="px-3 py-2">Last check</th><th className="px-3 py-2">Products in common</th><th className="px-3 py-2">Cheaper than us</th><th className="px-3 py-2">Same</th><th className="px-3 py-2">More expensive than us</th><th className="px-3 py-2">Typical gap</th><th /></tr>
              </thead>
              <tbody>
                {data.shopStats.map((s) => (
                  <tr key={s.shop} className="border-t border-line">
                    <td className="px-3 py-2 font-medium">{s.shop}{s.codePct > 0 && <span className="ms-2 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] text-violet-700">code −{s.codePct}%</span>}{s.supplier && <span className="ms-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">supplier</span>}</td>
                    <td className="px-3 py-2 text-xs">{!s.read ? <span className="text-red-700">not read</span> : s.read.error && !s.read.products ? <span className="text-red-700" title={s.read.error}>failed: {s.read.error.slice(0, 60)}</span> : <>{s.read.products.toLocaleString()} items read · {s.read.matched.toLocaleString()} matched ({s.read.byBarcode.toLocaleString()} by barcode){s.read.error && <span className="text-amber-700" title={s.read.error}> · stopped part-way</span>}</>}</td>
                    <td className="px-3 py-2">{s.n.toLocaleString()}</td>
                    <td className="px-3 py-2 text-red-700">{s.cheaper.toLocaleString()}</td>
                    <td className="px-3 py-2">{s.same.toLocaleString()}</td>
                    <td className="px-3 py-2 text-emerald-700">{s.dearer.toLocaleString()}</td>
                    <td className="px-3 py-2">{s.median === null ? "–" : s.median < 1 ? `usually ${Math.round((1 - s.median) * 100)}% cheaper than us` : s.median > 1 ? `usually ${Math.round((s.median - 1) * 100)}% more expensive than us` : "usually the same"}</td>
                    <td className="px-3 py-2 text-right"><button onClick={() => { setShop(s.shop); setPos("all"); }} className="text-xs underline">Show products</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search brand, product or ID" className="min-w-[220px] flex-1 rounded-lg border border-line bg-white px-3 py-2 text-sm" />
            <select value={pos} onChange={(e) => setPos(e.target.value as Pos)} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
              <option value="compared">Found at another shop</option>
              <option value="all">All products</option>
              <option value="dearer">A shop is cheaper</option>
              <option value="same">Same price</option>
              <option value="cheapest">We&apos;re cheaper</option>
              <option value="only-us">Not found elsewhere</option>
            </select>
            <select value={shop} onChange={(e) => setShop(e.target.value)} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
              <option value="">Any shop</option>
              {data.shopStats.map((s) => <option key={s.shop} value={s.shop}>{s.shop}</option>)}
            </select>
            <select value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
              <option value="">All categories</option>
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
              <option value="gap-desc">Most expensive vs others first</option>
              <option value="gap-asc">We&apos;re cheapest first</option>
              <option value="shops">Most shops first</option>
              <option value="margin">Lowest margin first</option>
              <option value="price">Highest price first</option>
              <option value="name">Brand A–Z</option>
            </select>
            <span className="text-xs text-muted">{rows.length.toLocaleString()} products{shop && <> at {shop} <button onClick={() => setShop("")} className="underline">clear</button></>}</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs text-muted">
                <tr>
                  <th className="px-3 py-2">Product</th><th className="px-3 py-2">Our price</th><th className="px-3 py-2">Cost · margin</th><th className="px-3 py-2">Lowest we can go</th>
                  <th className="px-3 py-2">{shop ? shop : "Cheapest other shop"}</th><th className="px-3 py-2">Gap</th><th className="px-3 py-2">Position</th><th className="px-3 py-2">Shops</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => {
                  const ref = shop ? p.shops.find((s) => s.shop === shop) : p.best ? { shop: p.best.shop, price: p.best.price } : undefined;
                  const gap = ref ? ((p.price - ref.price) / ref.price) * 100 : undefined;
                  const isOpen = open === p.id;
                  return (
                    <FragmentRow key={p.id}>
                      <tr onClick={() => setOpen(isOpen ? null : p.id)} className="cursor-pointer border-t border-line hover:bg-neutral-50">
                        <td className="px-3 py-2">
                          <p className="text-[11px] uppercase tracking-wide text-muted">{p.brand}</p>
                          <p className="font-medium leading-snug">{p.name}{p.size && <span className="text-muted"> · {p.size}</span>}</p>
                          {p.status && <p className="text-[11px] text-[#9b2c50]">{p.status}</p>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap"><b>{money(p.price)}</b>{p.regular > p.price + 0.005 && <span className="ms-1 text-xs text-muted line-through">{money(p.regular)}</span>}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{money(p.cost)}{p.marginPct !== undefined && <span className={`ms-1 text-xs ${p.marginPct < 10 ? "text-red-700" : "text-muted"}`}>{p.marginPct}%</span>}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{money(p.floor)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{ref ? <>{money(ref.price)} <span className="text-xs text-muted">{ref.shop}</span></> : "–"}</td>
                        <td className={`px-3 py-2 whitespace-nowrap font-semibold ${gap === undefined ? "" : gap > 0.5 ? "text-red-700" : gap < -0.5 ? "text-emerald-700" : ""}`}>{gap === undefined ? "–" : pct(Math.round(gap * 10) / 10)}</td>
                        <td className="px-3 py-2"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] ${POS_CLS[p.position]}`}>{POS_LABEL[p.position]}</span></td>
                        <td className="px-3 py-2">{p.shops.length}</td>
                      </tr>
                      {isOpen && (
                        <tr className="border-t border-line bg-neutral-50/60">
                          <td colSpan={8} className="px-3 py-3">
                            {p.shops.length === 0 ? <p className="text-sm text-muted">No shop listing found in this period.</p> : (
                              <table className="w-full text-xs">
                                <thead className="text-left text-muted"><tr><th className="py-1">Shop</th><th>Their price</th><th>vs ours</th><th>Their regular price</th><th>Regular vs regular</th><th>Matched by</th><th>Last seen</th><th>Recent prices</th><th /></tr></thead>
                                <tbody>
                                  {p.shops.map((s) => {
                                    const d = ((p.price - s.price) / s.price) * 100;
                                    return (
                                      <tr key={s.shop} className="border-t border-line/60">
                                        <td className="py-1.5 font-medium">{s.shop}{s.shop === data.neo && <span className="ms-1 text-amber-700">(supplier)</span>}</td>
                                        <td>{money(s.price)}{(() => { const cp = data.shopStats.find((x) => x.shop === s.shop)?.codePct ?? 0; return cp > 0 ? <span className="block text-violet-700">{money(Math.round(s.price * (1 - cp / 100) * 100) / 100)} with their code</span> : null; })()}</td>
                                        <td className={d > 0.5 ? "text-red-700" : d < -0.5 ? "text-emerald-700" : ""}>{Math.abs(d) <= 0.5 ? "same" : d > 0 ? `we're ${d.toFixed(1)}% more expensive` : `we're ${Math.abs(d).toFixed(1)}% cheaper`}</td>
                                        <td>{s.alwaysSale ? <>{money(s.price)} <span className="rounded bg-amber-50 px-1 text-amber-700" title={`Shows ${money(s.was)} crossed out for 30+ days: treated as their real regular price`}>always on sale</span></> : <>{money(s.was ?? s.price)}{!s.was && <span className="text-muted"> (no sale)</span>}</>}</td>
                                        {(() => { const rb = s.alwaysSale ? s.price : s.was ?? s.price; const dr = ((p.regular - rb) / rb) * 100; return <td className={dr > 0.5 ? "text-red-700" : dr < -0.5 ? "text-emerald-700" : ""}>{Math.abs(dr) <= 0.5 ? "same" : dr > 0 ? `ours ${dr.toFixed(1)}% higher` : `ours ${Math.abs(dr).toFixed(1)}% lower`}</td>; })()}
                                        <td>{s.how === "barcode" ? "Barcode" : s.how === "confirmed" ? "Confirmed by hand" : "Name & size"}</td>
                                        <td>{ago(s.seen)}</td>
                                        <td className="text-muted">{s.history.slice(-6).map(([, v]) => `$${v}`).join(" → ") || "–"}</td>
                                        <td className="text-right">{s.url && <a href={s.url} target="_blank" rel="noreferrer noopener" className="underline">Open</a>}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                            <p className="mt-2 text-xs"><a href={`/products/${p.slug}/`} target="_blank" rel="noreferrer" className="underline">Our product page</a> · ID {p.id}</p>
                          </td>
                        </tr>
                      )}
                    </FragmentRow>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <div className="flex items-center justify-center gap-2 text-sm">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border border-line bg-white px-3 py-1 disabled:opacity-40">Previous</button>
              <span>Page {page} of {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded border border-line bg-white px-3 py-1 disabled:opacity-40">Next</button>
            </div>
          )}
          <p className="text-xs text-muted">{data.lastCheck && <>Last price check {new Date(data.lastCheck).toLocaleString("en-GB", { timeZone: "Asia/Beirut" })}. </>}Read at {new Date(data.at).toLocaleString("en-GB", { timeZone: "Asia/Beirut" })} from prices seen in the last {data.days} day{data.days > 1 ? "s" : ""}. Gap compares what a customer pays today: our price now (sales and SuperPrice included) against their price now. "Regular vs regular" compares our price before any sale with theirs before any sale.</p>
        </>
      )}
    </div>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
