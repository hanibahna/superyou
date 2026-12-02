"use client";

// Admin → Visitors: live list of who's on the shop (refreshes every 10 s) and daily stats.

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Visitor } from "@/lib/visitors";

type Live = Visitor & { chatCode?: string };
type Day = { day: string; visitors: number; views: number; visits: number; new: number; returning: number };
type Stats = { daily: Day[]; unique: number; pages: [string, number][]; sources: [string, number][]; countries: [string, number][]; devices: [string, number][] };

const flag = (cc: string) => (/^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "🌐");
const countryName = (cc: string) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(cc) ?? cc; } catch { return cc; } };
const dur = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`; };
const devIcon = { phone: "📱", tablet: "📱", computer: "💻" } as const;
const pageName = (p: string) => (p === "/" ? "Home" : decodeURIComponent(p).replace(/^\/(ar\/)?/, "").replace(/\/$/, "").replace(/^products\//, "").replace(/[-/]/g, " ").slice(0, 60));
const dayLabel = (d: string) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

export function VisitorsView() {
  const [live, setLive] = useState<Live[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [days, setDays] = useState(7);
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState("");

  useEffect(() => {
    let stop = false;
    const loadLive = () => fetch("/api/admin/visitors/?live=1", { cache: "no-store" }).then((r) => r.json()).then((d) => { if (!stop) { setLive(d.live ?? []); setErr(""); } }).catch(() => setErr("Couldn't load"));
    loadLive();
    const a = setInterval(loadLive, 10_000);
    const b = setInterval(() => setNow(Date.now()), 1000);
    return () => { stop = true; clearInterval(a); clearInterval(b); };
  }, []);
  useEffect(() => {
    setStats(null);
    fetch(`/api/admin/visitors/?days=${days}`, { cache: "no-store" }).then((r) => r.json()).then((d) => setStats(d.stats)).catch(() => setErr("Couldn't load"));
  }, [days]);

  const today = stats?.daily[stats.daily.length - 1];
  const inBags = live.filter((v) => v.bag?.n);
  const max = Math.max(1, ...(stats?.daily.map((d) => d.visitors) ?? [1]));

  return (
    <div className="mt-5 space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <Card label="Online now" value={live.length} live />
        <Card label="With items in the bag" value={inBags.length} sub={inBags.length ? `$${inBags.reduce((s, v) => s + (v.bag?.v ?? 0), 0).toFixed(2)} in total` : undefined} />
        <Card label="Visitors today" value={today?.visitors ?? "…"} sub={today ? `${today.new} new · ${today.returning} returning` : undefined} />
        <Card label="Page views today" value={today?.views ?? "…"} />
      </div>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" /></span>
          <h2 className="font-semibold">On the shop now</h2>
          <span className="text-xs text-muted">updates every 10 seconds{err && ` · ${err}`}</span>
        </div>
        {!live.length ? <p className="text-sm text-muted">Nobody right now.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-start text-xs text-muted">
                <tr><th className="p-2 text-start">Who</th><th className="p-2 text-start">From</th><th className="p-2 text-start">Looking at</th><th className="p-2 text-start">On site</th><th className="p-2 text-start">Came from</th><th className="p-2 text-start">Bag</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {live.map((v) => (
                  <tr key={v.vid} className="align-top">
                    <td className="p-2">
                      <b>{v.name || `Visitor ${v.vid.slice(0, 4).toUpperCase()}`}</b>
                      <span className={`ms-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${v.returning ? "bg-brand-50 text-brand-700" : "bg-amber-50 text-amber-800"}`}>{v.returning ? `Returning · visit ${v.visits}` : "New"}</span>
                      {v.chatCode && <Link href="/admin/whatsapp/?tab=Website%20chat" className="ms-1.5 rounded-full bg-[#DCF8C6] px-1.5 py-0.5 text-[10px] font-bold text-[#075E54]">Chat #{v.chatCode}</Link>}
                      <span className="block text-xs text-muted">{devIcon[v.device]} {v.os} · {v.browser}{v.lang === "ar" ? " · Arabic" : ""}</span>
                    </td>
                    <td className="whitespace-nowrap p-2">{flag(v.country)} {v.city || countryName(v.country)}</td>
                    <td className="p-2">
                      <a href={v.path} target="_blank" rel="noreferrer" className="font-medium hover:underline">{v.title || pageName(v.path)}</a>
                      {v.trail.length > 1 && <span className="block text-xs text-muted">{v.pages} pages · before: {v.trail.slice(-4, -1).reverse().map(pageName).join(" ← ")}</span>}
                    </td>
                    <td className="whitespace-nowrap p-2 tabular-nums">{dur(now - Date.parse(v.since))}<span className="block text-xs text-muted">{now - Date.parse(v.last) < 15_000 ? "active" : `${dur(now - Date.parse(v.last))} ago`}</span></td>
                    <td className="p-2">{v.source}</td>
                    <td className="whitespace-nowrap p-2">{v.bag?.n ? <b>{v.bag.n} · ${v.bag.v.toFixed(2)}</b> : <span className="text-muted">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="me-auto font-semibold">Visitors per day</h2>
          {[1, 7, 30, 90].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${days === d ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line text-muted"}`}>{d === 1 ? "Today" : `${d} days`}</button>
          ))}
        </div>
        {!stats ? <p className="text-sm text-muted">Loading…</p> : (
          <>
            <p className="mb-3 text-sm"><b>{stats.unique.toLocaleString()}</b> people · <b>{stats.daily.reduce((s, d) => s + d.visits, 0).toLocaleString()}</b> visits · <b>{stats.daily.reduce((s, d) => s + d.views, 0).toLocaleString()}</b> page views</p>
            {stats.daily.length > 1 && (
              <div className="flex h-40 items-end gap-1 overflow-x-auto pb-6">
                {stats.daily.map((d) => (
                  <div key={d.day} className="group relative flex h-full min-w-[14px] flex-1 flex-col justify-end" title={`${dayLabel(d.day)}: ${d.visitors} visitors, ${d.views} page views`}>
                    <div className="rounded-t bg-brand-500/80 group-hover:bg-brand-600" style={{ height: `${(d.visitors / max) * 100}%`, minHeight: d.visitors ? 2 : 0 }} />
                    {stats.daily.length <= 31 && <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-muted">{stats.daily.length <= 7 ? dayLabel(d.day).split(" ")[0] : d.day.slice(6)}</span>}
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Top title="Top pages" rows={stats.pages.map(([p, n]) => [<a key={p} href={p} target="_blank" rel="noreferrer" className="hover:underline">{pageName(p)}</a>, n])} />
              <Top title="Where they came from" rows={stats.sources.map(([s, n]) => [s, n])} />
              <Top title="Countries" rows={stats.countries.map(([c, n]) => [`${flag(c)} ${c === "??" ? "Unknown" : countryName(c)}`, n])} />
              <Top title="Devices" rows={stats.devices.map(([d, n]) => [`${devIcon[d as Visitor["device"]] ?? ""} ${d}`, n])} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Card({ label, value, sub, live }: { label: string; value: number | string; sub?: string; live?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm">
      <p className="text-xs text-muted">{live && <span className="me-1 inline-block h-2 w-2 rounded-full bg-green-500" />}{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}

function Top({ title, rows }: { title: string; rows: [React.ReactNode, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {!rows.length ? <p className="text-xs text-muted">No data yet.</p> : (
        <ul className="space-y-1 text-sm">
          {rows.map(([label, n], i) => (
            <li key={i} className="relative overflow-hidden rounded px-2 py-1">
              <span className="absolute inset-y-0 start-0 bg-brand-50" style={{ width: `${(n / max) * 100}%` }} />
              <span className="relative flex justify-between gap-2"><span className="truncate">{label}</span><b className="tabular-nums">{n}</b></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
