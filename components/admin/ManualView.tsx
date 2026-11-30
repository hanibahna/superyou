"use client";

// Admin → Team → Manual: the whole admin manual with a search box. Typing filters the sections,
// lists the matching lines with a jump link, and highlights every match on the page.

import { useEffect, useMemo, useRef, useState } from "react";
import type { ManualSection } from "@/lib/manual";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function snippets(text: string, q: string, max = 3): string[] {
  const t = norm(text);
  const out: string[] = [];
  let from = 0;
  while (out.length < max) {
    const i = t.indexOf(q, from);
    if (i < 0) break;
    const a = Math.max(0, text.lastIndexOf(" ", Math.max(0, i - 60)));
    const b = text.indexOf(" ", Math.min(text.length, i + q.length + 80));
    out.push(`${a > 0 ? "…" : ""}${text.slice(a, b < 0 ? undefined : b).trim()}${b > 0 ? "…" : ""}`);
    from = i + q.length;
  }
  return out;
}

export function ManualView({ sections, updated }: { sections: ManualSection[]; updated: string }) {
  const [q, setQ] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const query = norm(q.trim());
  const words = useMemo(() => query.split(/\s+/).filter((w) => w.length > 1), [query]);
  const shown = useMemo(() => (words.length ? sections.filter((s) => words.every((w) => norm(s.text).includes(w))) : sections), [sections, words]);

  // Highlight matches inside the shown sections.
  useEffect(() => {
    const root = body.current;
    if (!root) return;
    root.querySelectorAll("mark[data-hit]").forEach((m) => m.replaceWith(document.createTextNode(m.textContent ?? "")));
    root.normalize();
    if (!words.length) return;
    const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const n of nodes) {
      if (!re.test(n.data)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      n.data.replace(re, (m, _g, at: number) => {
        frag.append(n.data.slice(last, at));
        const mark = document.createElement("mark");
        mark.dataset.hit = "1";
        mark.textContent = m;
        frag.append(mark);
        last = at + m.length;
        return m;
      });
      frag.append(n.data.slice(last));
      n.replaceWith(frag);
    }
  }, [words, shown]);

  const jump = (id: string) => document.getElementById(`m-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="manual">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Manual</h1>
          <p className="text-sm text-muted">How to use every page of the admin, with diagrams. Updated {updated}. <a href="/admin/help/" className="text-brand-600 underline">Short how-tos</a></p>
        </div>
      </div>
      <div className="sticky top-0 z-20 -mx-4 mb-5 border-b border-line bg-[#f5f6f5]/95 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand-500">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the manual: coupon, delivery fee, website chat, stock…" className="w-full py-2.5 text-sm outline-none" aria-label="Search the manual" autoFocus />
          {q && <button onClick={() => setQ("")} className="text-sm text-muted hover:text-ink">Clear</button>}
        </div>
        {words.length > 0 && <p className="mt-2 text-xs text-muted">{shown.length ? `${shown.length} section${shown.length > 1 ? "s" : ""} match` : "Nothing found. Try another word (e.g. “sale”, “courier”, “points”)."}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="hidden lg:block">
          <div className="sticky top-24 space-y-1 text-sm">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Contents</p>
            {sections.map((s) => (
              <button key={s.id} onClick={() => jump(s.id)} className={`block w-full rounded-lg px-3 py-1.5 text-start hover:bg-white ${shown.includes(s) ? "" : "opacity-40"}`}>{s.title}</button>
            ))}
          </div>
        </nav>
        <div ref={body} className="min-w-0 space-y-6">
          {words.length > 0 && shown.length > 0 && (
            <section className="rounded-xl bg-white p-4 shadow-sm">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Matches</p>
              <ul className="space-y-2 text-sm">
                {shown.flatMap((s) => snippets(s.text, words[0]).map((t, i) => (
                  <li key={`${s.id}-${i}`}><button onClick={() => jump(s.id)} className="text-start"><b className="text-brand-600">{s.title}:</b> {t}</button></li>
                )))}
              </ul>
            </section>
          )}
          {shown.map((s) => (
            <section key={s.id} id={`m-${s.id}`} className="scroll-mt-24 rounded-xl bg-white p-5 shadow-sm lg:p-7">
              <h2 className="mb-3 text-xl font-semibold">{s.title}</h2>
              <div className="manual-body" dangerouslySetInnerHTML={{ __html: s.html }} />
            </section>
          ))}
        </div>
      </div>
      <style>{`
        .manual-body p{margin:.6rem 0;font-size:.9rem;line-height:1.55}
        .manual-body p.caption{margin-top:-.2rem;text-align:center;font-size:.75rem;color:var(--color-muted,#6b7280)}
        .manual-body ul,.manual-body ol{margin:.6rem 0 .8rem 1.25rem;font-size:.9rem;line-height:1.5}
        .manual-body ul{list-style:disc}.manual-body ol{list-style:decimal}
        .manual-body li{margin:.3rem 0}
        .manual-body li.task{list-style:none;margin-left:-1.25rem;display:flex;gap:.5rem}
        .manual-body li.task .box{flex:none;width:1rem;height:1rem;margin-top:.15rem;border:1.5px solid #9ca3af;border-radius:4px;font-size:.7rem;line-height:.9rem;text-align:center}
        .manual-body figure{margin:1rem 0;border:1px solid #e5e7eb;border-radius:12px;padding:.75rem;background:#fff}
        .manual-body figure img{width:100%;height:auto;max-width:760px;margin:0 auto;display:block}
        .manual-body .tbl{overflow-x:auto;margin:.8rem 0}
        .manual-body table{width:100%;border-collapse:collapse;font-size:.82rem}
        .manual-body th{background:#f5f6f5;text-align:start;font-weight:600}
        .manual-body th,.manual-body td{border:1px solid #e5e7eb;padding:.45rem .6rem;vertical-align:top}
        .manual-body a{color:#0b7a5a;text-decoration:underline}
        .manual mark{background:#fde68a;border-radius:2px;padding:0 1px}
      `}</style>
    </div>
  );
}
