"use client";

import { brandHref } from "@/lib/brand-pages";
import { cleanName } from "@/lib/data/catalog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/format";
import { imgUrl } from "@/lib/img";
import { useSite, useT } from "@/lib/site-context";
import { SearchIcon } from "./Icons";
import { PhotoSearch } from "./PhotoSearch";

type Suggest = {
  products: { slug: string; name: string; brand: string; price: number; image?: string; href?: string }[];
  brands: string[];
  categories: { slug: string; name: string }[];
  concerns: { slug: string; name: string }[];
  redirect?: string;
};

/** Search field with suggestions while typing (Admin → Search → "Suggestions while typing"). */

/** Suggestions already fetched in this visit, by lowercase query. */
const suggestCache = new Map<string, Suggest>();
export function SearchBox({ onDone, className = "", autoFocus = false, departments, sellers }: { onDone?: () => void; className?: string; autoFocus?: boolean; /** Marketplace copy: a department picker ("All" by default) in front of the field. */ departments?: { slug: string; name: string }[]; /** Marketplace copy: sellers suggested by name. */ sellers?: { slug: string; name: string; area: string }[] }) {
  const [dept, setDept] = useState("");
  const tx = useT();
  const { search, lang } = useSite();
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { try { setRecent(JSON.parse(localStorage.getItem("sy:searches") ?? "[]")); } catch { /* ignore */ } }, []);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Suggest | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Rotating examples in the empty box ("Try: Sunscreen"), from Admin → Search → popular searches.
  const examples = search.popular.length ? search.popular : ["Sunscreen", "Vitamin C", "CeraVe", "Collagen"];
  const [ex, setEx] = useState(-1);
  useEffect(() => {
    if (q || examples.length < 2) return;
    const id = setInterval(() => setEx((i) => (i + 1) % examples.length), 3000);
    return () => clearInterval(id);
  }, [q, examples.length]);

  useEffect(() => {
    if (!search.predictive || q.trim().length < 2) return setData(null);
    // Answers already fetched this visit show at once (typing back, or retyping a word).
    const key = q.trim().toLowerCase();
    const seen = suggestCache.get(key);
    if (seen) return setData(seen);
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search/suggest/?q=${encodeURIComponent(key)}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((d: Suggest) => { suggestCache.set(key, d); setData(d); })
        .catch(() => {});
    }, 110);
    return () => (clearTimeout(t), ctl.abort());
  }, [q, search.predictive]);

  useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    onDone?.();
    router.push(href);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    try { localStorage.setItem("sy:searches", JSON.stringify([term, ...recent.filter((r) => r !== term)].slice(0, 6))); } catch { /* ignore */ }
    go(dept ? `/shop/?q=${encodeURIComponent(term)}&category=${encodeURIComponent(dept)}` : data?.redirect ?? `/shop/?q=${encodeURIComponent(term)}`);
  };

  const empty = data && !data.products.length && !data.brands.length && !data.categories.length && !data.concerns.length;

  return (
    <div ref={box} className={`relative ${className}`}>
      <form onSubmit={submit} role="search">
        <label className={`flex items-center gap-2 border-2 bg-white shadow-sm ${departments ? "overflow-hidden rounded-xl border-[#f5a524] py-0 pe-0 ps-0 focus-within:ring-2 focus-within:ring-[#f5a524]/40" : "rounded-full border-brand-500 py-1 pe-1 ps-4 focus-within:ring-2 focus-within:ring-brand-500/30"}`}>
          {departments ? (
            <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label={tx("Search in")} style={{ width: `${Math.min(9, Math.max(3, (departments.find((x) => x.slug === dept)?.name ?? tx("All")).length)) + 2.2}ch` }} className="hidden h-10 shrink-0 cursor-pointer border-e border-line bg-[#f3f3f3] px-1.5 text-xs text-ink outline-none md:block">
              <option value="">{tx("All")}</option>
              {departments.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
            </select>
          ) : <SearchIcon width={18} height={18} className="shrink-0 text-brand-600" />}
          {departments && <span className="w-3 shrink-0 md:hidden" />}
          <input
            value={q}
            onChange={(e) => (setQ(e.target.value), setOpen(true))}
            onFocus={() => setOpen(true)}
            autoFocus={autoFocus}
            placeholder={ex >= 0 ? `${tx("Try:")} ${examples[ex % examples.length]}` : lang === "ar" ? "ابحث عن منتج، ماركة أو مشكلة…" : tx("Search products, brands or concerns…")}
            aria-label={tx("Search")}
            className="min-w-0 w-full bg-transparent py-1 text-sm outline-none placeholder:text-muted"
          />
          <PhotoSearch />
          {departments ? (
            <button type="submit" aria-label={tx("Search")} className="grid h-10 w-12 shrink-0 place-items-center bg-[#f5a524] text-ink hover:bg-[#f0b84a]"><SearchIcon width={20} height={20} /></button>
          ) : (
            <button type="submit" className="shrink-0 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-ink ring-1 ring-ink/15 transition hover:bg-ink hover:text-white">{tx("Search")}</button>
          )}
        </label>
      </form>
      {open && (q.trim().length < 2 ? search.popular.length + recent.length > 0 : !!data) && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-white p-3 text-sm text-ink shadow-xl">
          {q.trim().length < 2 ? (
            <>
              {recent.length > 0 && (
                <div className="mb-3">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{tx("Recent searches")}</p>
                  <div className="flex flex-wrap gap-2">
                    {recent.map((p) => <button key={p} onClick={() => go(`/shop/?q=${encodeURIComponent(p)}`)} className="rounded-full bg-[#f2f2f2] px-3 py-1">{p}</button>)}
                  </div>
                </div>
              )}
              {search.popular.length > 0 && <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{tx("Popular searches")}</p>}
              <div className="flex flex-wrap gap-2">
                {search.popular.map((p) => (
                  <button key={p} onClick={() => go(`/shop/?q=${encodeURIComponent(p)}`)} className="rounded-full border border-line px-3 py-1 hover:border-brand-500">{p}</button>
                ))}
              </div>
            </>
          ) : empty ? (
            <p className="p-2 text-muted">{tx("No matches yet. Press Enter to search everything.")}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-[1fr_200px]">
              <div>
                {/* Marketplace copy: sellers whose name matches. */}
                {sellers && sellers.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 3).map((x) => (
                  <button key={x.slug} type="button" onClick={() => go(`/sellers/${x.slug}/`)} className="mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start hover:bg-brand-50"><span className="grid h-6 w-6 place-items-center rounded-full bg-[#232f3e] text-[10px] font-bold text-white">{x.name.replace(/^Demo /, "").slice(0, 1)}</span><span><b>{x.name}</b> <span className="text-xs text-muted">· seller · {x.area}</span></span></button>
                ))}
                {/* Marketplace copy: the search limited to a department, like "sunscreen in Skincare". */}
                {departments && data!.categories.length > 0 && (
                  <ul className="mb-2 border-b border-line pb-2">
                    {data!.categories.slice(0, 3).map((c) => (
                      <li key={c.slug}><button type="button" onClick={() => go(`/shop/?q=${encodeURIComponent(q.trim())}&category=${encodeURIComponent(c.slug)}`)} className="w-full rounded-lg px-2 py-1.5 text-start hover:bg-brand-50"><b>{q.trim()}</b> <span className="text-muted">in</span> <span className="font-semibold text-brand-600">{c.name}</span></button></li>
                    ))}
                  </ul>
                )}
                {data!.products.length > 0 && <p className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">{tx("Products")}</p>}
                <ul>
                  {data!.products.map((p) => (
                    <li key={p.slug}>
                      <Link href={p.href ?? `/products/${p.slug}/`} onClick={() => (setOpen(false), onDone?.())} className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-brand-50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.image ? <img src={imgUrl(p.image, 96)} alt="" className="h-10 w-10 rounded object-contain" /> : <span className="h-10 w-10 rounded bg-brand-50" />}
                        <span className="flex-1 leading-tight"><span className="block text-xs text-muted">{p.brand}</span>{cleanName(p.name)}</span>
                        <span className="font-semibold">{p.price > 0 ? money(p.price) : "Sold out"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <button onClick={submit} className="mt-2 w-full rounded-lg bg-brand-50 py-2 font-semibold text-brand-700">See all results for “{q.trim()}”</button>
              </div>
              <div className="space-y-3">
                {[
                  ["Brands", data!.brands.map((b) => ({ label: b, href: brandHref(b) }))],
                  ["Categories", data!.categories.map((c) => ({ label: c.name, href: `/shop/${c.slug}/` }))],
                  ["Concerns", data!.concerns.map((c) => ({ label: c.name, href: `/shop/?concern=${c.slug}` }))],
                ].map(([title, items]) =>
                  (items as { label: string; href: string }[]).length ? (
                    <div key={title as string}>
                      <p className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">{title as string}</p>
                      {(items as { label: string; href: string }[]).map((i) => (
                        <button key={i.href} onClick={() => go(i.href)} className="block w-full rounded px-1.5 py-1 text-left hover:bg-brand-50">{i.label}</button>
                      ))}
                    </div>
                  ) : null,
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
