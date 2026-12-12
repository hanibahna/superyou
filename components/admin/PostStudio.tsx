"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { blankSlide, slideUrl, type Format, type Lang, type Layout, type PostLang, type Slide, type StudioPost, type Theme } from "@/lib/studio";

// Admin → Marketing → Post studio. Type the words, add pictures, pick single or multi-page; the server draws every
// slide in the SuperYou design (fonts, colours, frame, logo, sizes fitted to the text). Save, check the preview,
// then publish to Instagram and/or Facebook. Changed it later? Update the Facebook text in place, or replace the post.

// slides/caption are the language being edited (view); "other" holds the other language's version, if any.
type Version = { slides: Slide[]; caption: string };
type Draft = { id?: string; name: string; format: Format; theme: Theme; slides: Slide[]; caption: string; view?: Lang; other?: Version };
const split = (d: Draft): { en: Version; ar?: Version } => d.view === "ar"
  ? { en: d.other ?? { slides: d.slides, caption: d.caption }, ar: { slides: d.slides, caption: d.caption } }
  : { en: { slides: d.slides, caption: d.caption }, ar: d.other };

const STARTERS: { label: string; make: () => Draft }[] = [
  { label: "Announcement (3 pages)", make: () => ({ name: "New announcement", format: "feed", theme: "christmas", caption: "", slides: [
    { ...blankSlide("cover"), kicker: "New at SuperYou", title: "Your big headline here", body: "One line that says why it matters.", cta: "Swipe →" },
    { ...blankSlide("steps"), kicker: "How it works", title: "Three easy steps", items: ["First step", "Second step", "Third step"] },
    { ...blankSlide("text"), kicker: "Good to know", title: "The details", body: "Dates, rules and where to find it.", cta: "superyoulb.com" },
  ] }) },
  { label: "Product (1 page)", make: () => ({ name: "Product post", format: "feed", theme: "everyday", caption: "", slides: [{ ...blankSlide("image"), kicker: "Best seller", title: "Product name", body: "What it does, in one line.", cta: "Shop now" }] }) },
  { label: "Story (2 frames)", make: () => ({ name: "New story", format: "story", theme: "christmas", caption: "", slides: [
    { ...blankSlide("cover"), kicker: "Today only", title: "Your headline", body: "", cta: "Tap the link" },
    { ...blankSlide("text"), title: "The details", body: "Add the key information here.", cta: "superyoulb.com" },
  ] }) },
  { label: "Blank", make: () => ({ name: "Untitled post", format: "feed", theme: "everyday", caption: "", slides: [blankSlide("cover")] }) },
];

const LAYOUTS: { v: Layout; label: string }[] = [
  { v: "cover", label: "Cover (big title, centred)" },
  { v: "text", label: "Text" },
  { v: "steps", label: "Steps / list" },
  { v: "image", label: "Big picture" },
  { v: "full", label: "Finished design (picture as is)" },
];

const box = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm";

async function api(body: unknown) {
  const r = await fetch("/api/admin/studio/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error || `Error ${r.status}`);
  return d;
}

export function PostStudio() {
  const [posts, setPosts] = useState<StudioPost[]>([]);
  const [d, setD] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<StudioPost | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [prev, setPrev] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(() => fetch("/api/admin/studio/", { cache: "no-store" }).then((r) => r.json()).then((x) => setPosts(x.posts ?? [])), []);
  useEffect(() => { load(); }, [load]);

  const open = (p: StudioPost) => { setD({ id: p.id, name: p.name, format: p.format, theme: p.theme, slides: p.slides, caption: p.caption, view: "en", other: p.ar }); setSaved(p); setDirty(false); setMsg(""); setPostLang(p.ar ? "both" : "en"); };
  const [postLang, setPostLang] = useState<PostLang>("en");
  // Switch the language being edited (the other version is kept aside, untouched).
  const switchView = (lang: Lang) => setD((x) => {
    if (!x || (x.view ?? "en") === lang || !x.other) return x;
    return { ...x, view: lang, slides: x.other.slides, caption: x.other.caption, other: { slides: x.slides, caption: x.caption } };
  });
  const translate = async () => {
    if (!d) return;
    const { en, ar } = split(d);
    if (ar && !window.confirm("Replace the Arabic version with a fresh one from the English?")) return;
    setBusy("translate"); setMsg("Writing the Arabic version… (about 30 seconds)");
    try {
      const r = await api({ translate: { slides: en.slides, caption: en.caption, format: d.format } });
      const arV: Version = { slides: r.slides, caption: r.caption };
      setD((x) => (x ? { ...x, view: "ar", slides: arV.slides, caption: arV.caption, other: en } : x));
      setDirty(true);
      if (postLang === "en") setPostLang("both");
      setMsg(`Arabic version ready: check it, edit anything, then Save.${r.note ? ` ${r.note}` : ""}`);
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(""); }
  };
  const edit = (patch: Partial<Draft>) => { setD((x) => (x ? { ...x, ...patch } : x)); setDirty(true); };
  const editSlide = (i: number, patch: Partial<Slide>) => d && edit({ slides: d.slides.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  // Live preview: redraw every slide a moment after typing stops.
  useEffect(() => {
    if (!d) { setPrev([]); return; }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const of = d.format === "story" ? 1 : d.slides.length;
      const urls = await Promise.all(d.slides.map(async (slide, i) => {
        const r = await fetch("/api/admin/studio/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preview: { format: d.format, theme: d.theme, slide, n: i + 1, of, lang: d.view ?? "en" } }) }).catch(() => null);
        if (!r?.ok || !r.headers.get("content-type")?.includes("image")) return "";
        return URL.createObjectURL(await r.blob());
      }));
      setPrev((old) => { old.forEach((u) => u && URL.revokeObjectURL(u)); return urls; });
    }, 700);
  }, [d]);

  const save = async () => {
    if (!d) return null;
    setBusy("save"); setMsg("");
    try {
      const { en, ar } = split(d);
      const { post } = await api({ save: { id: d.id, name: d.name, format: d.format, theme: d.theme, slides: en.slides, caption: en.caption, ...(ar ? { ar } : {}) } });
      setSaved(post); setD((x) => (x ? { ...x, id: post.id } : x)); setDirty(false); load();
      return post as StudioPost;
    } catch (e) { setMsg((e as Error).message); return null; } finally { setBusy(""); }
  };

  const run = async (label: string, body: unknown, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(label); setMsg("");
    try {
      const r = await api(body);
      if (r.post) setSaved(r.post);
      setMsg(r.errors?.length ? `Done, with problems: ${r.errors.join("; ")}. Remove it by hand in the app if it's still there.` : "Done.");
      load();
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(""); }
  };

  const publish = async (to: "ig" | "fb") => {
    const p = dirty || !saved ? await save() : saved;
    if (!p) return;
    if (postLang !== "en" && !p.ar) { setMsg("Translate to Arabic first (and Save), or choose English."); return; }
    const where = to === "ig" ? "Instagram" : "Facebook";
    const n = postLang === "ar" ? p.ar?.slides.length ?? 0 : postLang === "one" ? p.slides.length + (p.ar?.slides.length ?? 0) : p.slides.length;
    const what = p.format === "story" ? `${n} stor${n > 1 ? "ies" : "y"}` : n > 1 ? `a ${n}-page post` : "a post";
    const how = { en: `${what} in English`, ar: `${what} in Arabic`, both: `two posts (English and Arabic)`, one: `${what} with English then Arabic pages` }[postLang];
    await run(to, { publish: { id: p.id, to, lang: postLang } }, `Publish ${how} to ${where} now? It goes live straight away.`);
  };

  const replace = async (to: "ig" | "fb", lang: Lang = "en") => {
    const p = dirty || !saved ? await save() : saved;
    if (!p) return;
    const where = to === "ig" ? "Instagram" : "Facebook";
    if (!window.confirm(`Replace the live ${where} post with this version? The old one is removed and the new one is published (likes and comments on the old one are lost).`)) return;
    await run(`un-${to}`, { unpublish: { id: p.id, from: to, lang } });
    await run(to, { publish: { id: p.id, to, lang } });
  };

  // Rebuild an uploaded graphic as SuperYou pages: Claude rewrites its message into our layouts.
  const [rbProduct, setRbProduct] = useState("");
  const [rbPages, setRbPages] = useState("");
  const [changeReq, setChangeReq] = useState("");
  const [prevVersion, setPrevVersion] = useState<{ slides: Slide[]; caption: string } | null>(null);
  const revise = async () => {
    if (!d || !changeReq.trim()) return;
    setBusy("revise"); setMsg("Updating the post… (about 20 seconds)");
    const r = await fetch("/api/admin/studio/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revise: { slides: d.slides, caption: d.caption, format: d.format, request: changeReq.trim() } }) }).then((x) => x.json()).catch(() => ({ error: "Update failed" }));
    setBusy("");
    if (r.slides?.length) { setPrevVersion({ slides: d.slides, caption: d.caption }); edit({ slides: r.slides, caption: r.caption ?? d.caption }); setChangeReq(""); setMsg(`Updated: ${r.slides.length} page${r.slides.length > 1 ? "s" : ""}. ${r.note ?? ""} Not saved yet.`); }
    else setMsg(r.error || "Update failed");
  };
  type Sug = { id: string; slug: string; brand: string; name: string; price: number; image: string; why: string };
  const [sugs, setSugs] = useState<Sug[]>([]);
  const [pickedSugs, setPickedSugs] = useState<Set<string>>(new Set());
  const [sugCount, setSugCount] = useState("");
  const [sugMode, setSugMode] = useState<"each" | "list">("each");
  const [sugTopic, setSugTopic] = useState("");
  const [sugPrice, setSugPrice] = useState(true);
  const setCount = (v: string) => { setSugCount(v); const k = Math.max(0, Math.min(sugs.length, Number(v) || 0)); setPickedSugs(new Set(sugs.slice(0, k).map((x) => x.slug))); };
  const findProducts = async () => {
    const q = sugTopic.split(",").map((x) => x.trim()).filter((x) => x.length > 1).slice(0, 6);
    if (!q.length) return;
    setBusy("suggest");
    const r = await fetch("/api/admin/studio/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ suggest: { searches: q } }) }).then((x) => x.json()).catch(() => ({}));
    setBusy("");
    const found: Sug[] = r.suggestions ?? [];
    if (!found.length) { setMsg("No matching products in stock."); return; }
    // New results go first; ticked products from earlier searches stay.
    setSugs((old) => [...found, ...old.filter((x) => pickedSugs.has(x.slug) && !found.some((f) => f.slug === x.slug))]);
  };
  const addProducts = (only?: Sug) => {
    if (!d) return;
    const chosen = only ? [only] : sugs.filter((x) => pickedSugs.has(x.slug));
    if (!chosen.length) return;
    const money = (n: number) => `$${n.toFixed(2).replace(/\.00$/, "")}`;
    // Product pages go before the last page (which carries the call to action), when there is one.
    const last = d.slides.length > 1 ? d.slides[d.slides.length - 1] : null;
    const head = last ? d.slides.slice(0, -1) : d.slides;
    const pages: Slide[] = sugMode === "each"
      ? chosen.map((p) => ({ layout: "image", kicker: p.brand.slice(0, 60), title: p.name.slice(0, 140), body: sugPrice ? `${money(p.price)} on superyoulb.com` : "On superyoulb.com", items: [], image: p.image, fit: "contain", cta: "Shop now" }))
      : [{ layout: "steps", kicker: "Shop the routine", title: "Our picks for this", body: "", items: chosen.slice(0, 6).map((p) => `${p.brand} ${p.name}${sugPrice ? ` · ${money(p.price)}` : ""}`.slice(0, 140)), image: "", fit: "contain", cta: "Shop now" }];
    const next = [...head, ...pages, ...(last ? [last] : [])];
    if (next.length > 10) { setMsg(`That makes ${next.length} pages; a post holds 10. Pick fewer products, or choose "one list page".`); return; }
    edit({ slides: next });
    setMsg(`Added ${chosen.length} product${chosen.length > 1 ? "s" : ""}${sugMode === "list" ? " on one page" : ""}.${sugMode === "list" && chosen.length > 6 ? " A list page holds 6: the first 6 were used." : ""}`);
  };
  const rebuild = async (images: string | string[]) => {
    const list = Array.isArray(images) ? images : [images];
    if (!d) return;
    const hasContent = d.slides.some((x) => x.title || x.body || x.items.length) || d.caption;
    if (hasContent && !window.confirm(`Replace this post's pages and caption with a version rebuilt from ${list.length > 1 ? `the ${list.length} pictures` : "the picture"}?`)) return;
    setBusy("rebuild"); setMsg(`Reading ${list.length > 1 ? `the ${list.length} pictures` : "the picture"} and rebuilding in our layout… (about ${list.length > 1 ? "a minute" : "20 seconds"})`);
    const r = await fetch("/api/admin/studio/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rebuild: { images: list, format: d.format, ...(rbProduct.trim() ? { product: rbProduct.trim() } : {}), ...(Number(rbPages) > 0 ? { pages: Math.min(10, Math.round(Number(rbPages))) } : {}) } }) }).then((x) => x.json()).catch(() => ({ error: "Rebuild failed" }));
    setBusy("");
    if (r.slides?.length) { setSugs(r.suggestions ?? []); setPickedSugs(new Set()); setSugCount(""); edit({ slides: r.slides, ...(d.format !== "story" && r.caption ? { caption: r.caption } : {}) }); setMsg(`Rebuilt as ${r.slides.length} page${r.slides.length > 1 ? "s" : ""}. Check the wording before publishing.${r.note ? ` ${r.note}` : ""}`); }
    else setMsg(r.error || "Rebuild failed");
  };
  const rebuildUpload = async (files: File[]) => {
    const pick = files.slice(0, 10);
    if (files.length > 10) window.alert("Up to 10 pictures at a time: the first 10 are used.");
    setBusy("rebuild"); setMsg(`Uploading ${pick.length > 1 ? `${pick.length} pictures` : "the picture"}…`);
    const urls: string[] = [];
    for (const file of pick) {
      const f = new FormData(); f.append("file", file);
      const r = await fetch("/api/admin/upload/", { method: "POST", body: f }).then((x) => x.json()).catch(() => ({ error: "Upload failed" }));
      if (!r.url) { setBusy(""); setMsg(`${file.name}: ${r.error || "Upload failed"}`); return; }
      urls.push(r.url);
    }
    setBusy("");
    await rebuild(urls);
  };

  const upload = async (i: number, file: File) => {
    setBusy(`up-${i}`);
    const f = new FormData(); f.append("file", file);
    const r = await fetch("/api/admin/upload/", { method: "POST", body: f }).then((x) => x.json()).catch(() => ({ error: "Upload failed" }));
    setBusy("");
    if (r.url) editSlide(i, { image: r.url }); else setMsg(r.error || "Upload failed");
  };

  if (!d) {
    return (
      <div className="mt-6 space-y-6">
        <div>
          <h2 className="font-semibold">Start a new post</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {STARTERS.map((s) => <button key={s.label} onClick={() => { setD(s.make()); setSaved(null); setDirty(true); }} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold hover:border-brand-500">{s.label}</button>)}
          </div>
        </div>
        <div>
          <h2 className="font-semibold">Saved posts</h2>
          {posts.length === 0 ? <p className="mt-2 text-sm text-muted">None yet.</p> : (
            <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-white">
              {posts.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={slideUrl(p, 1, "")} alt="" className="h-14 w-11 rounded object-cover" />
                  <button onClick={() => open(p)} className="min-w-0 flex-1 text-start">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="text-xs text-muted">{p.format === "story" ? "Story" : p.format === "square" ? "Square post" : "Post"} · {p.slides.length} page{p.slides.length > 1 ? "s" : ""} · {p.theme} · saved {new Date(p.updatedAt).toLocaleString()}</span>
                  </button>
                  <span className="flex gap-1 text-[11px] font-semibold">
                    {(p.published.ig || p.published.igStory?.length) && <span className="rounded-full bg-pink-100 px-2 py-0.5 text-pink-700">Instagram</span>}
                    {(p.published.fb || p.published.fbStory?.length) && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-blue-700">Facebook</span>}
                    {!p.published.ig && !p.published.fb && !p.published.igStory?.length && !p.published.fbStory?.length && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">Draft</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  const live = saved?.published ?? {};
  const onIgEn = !!(live.ig || live.igStory?.length), onIgAr = !!(live.igAr || live.igStoryAr?.length);
  const onFbEn = !!(live.fb || live.fbStory?.length), onFbAr = !!(live.fbAr || live.fbStoryAr?.length);
  // A publish button shows while the chosen language isn't live yet on that network.
  const want = postLang === "ar" ? ["ar"] : postLang === "both" ? ["en", "ar"] : ["en"];
  const onIg = want.every((l) => (l === "ar" ? onIgAr : onIgEn));
  const onFb = want.every((l) => (l === "ar" ? onFbAr : onFbEn));
  const anyLive = onIgEn || onIgAr || onFbEn || onFbAr;
  const view = d.view ?? "en";
  const hasAr = view === "ar" || !!d.other;
  const story = d.format === "story";

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <div className="flex items-center gap-2">
          <button onClick={() => { if (!dirty || window.confirm("Leave without saving?")) { setD(null); setSaved(null); } }} className="text-sm text-muted hover:underline">← All posts</button>
          {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3">
          <div className="flex rounded-full border border-line p-0.5 text-sm font-semibold">
            <button onClick={() => switchView("en")} className={`rounded-full px-4 py-1.5 ${view === "en" ? "bg-ink text-white" : ""}`}>English</button>
            <button onClick={() => (hasAr ? switchView("ar") : translate())} disabled={busy === "translate"} className={`rounded-full px-4 py-1.5 ${view === "ar" ? "bg-ink text-white" : ""}`}>العربية</button>
          </div>
          <button onClick={translate} disabled={busy === "translate"} className="rounded-full border border-brand-300 px-4 py-1.5 text-sm font-semibold text-brand-700 disabled:opacity-50">{busy === "translate" ? "Writing Arabic…" : hasAr ? "Re-translate from English" : "Translate to Arabic"}</button>
          <span className="w-full text-xs text-muted">{view === "ar" ? "Editing the Arabic version. Pictures and layout match the English; changes here don't touch the English." : hasAr ? "Editing the English version. An Arabic version exists: switch to العربية to check or edit it." : "Write in English, then Translate to Arabic: it's rewritten for Arabic readers, not word by word."}</span>
        </div>

        <div className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-muted sm:col-span-2">Name (only you see it)<input value={d.name} onChange={(e) => edit({ name: e.target.value })} className={box} /></label>
          <label className="text-xs font-semibold text-muted">Format
            <select value={d.format} onChange={(e) => edit({ format: e.target.value as Format })} className={box}>
              <option value="feed">Post, portrait 4:5 (best in the feed)</option>
              <option value="square">Post, square 1:1</option>
              <option value="story">Story 9:16 (each page is one story)</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-muted">Look
            <select value={d.theme} onChange={(e) => edit({ theme: e.target.value as Theme })} className={box}>
              <option value="christmas">Christmas (pine and gold)</option>
              <option value="everyday">SuperYou everyday (plum and rose)</option>
            </select>
          </label>
          {!story && <label className="text-xs font-semibold text-muted sm:col-span-2">Caption (Instagram and Facebook text, hashtags included)<textarea dir={view === "ar" ? "rtl" : "ltr"} value={d.caption} onChange={(e) => edit({ caption: e.target.value })} rows={5} maxLength={2200} className={box} /></label>}
        </div>

        <div className="rounded-xl border border-brand-300 bg-white p-4">
          <p className="font-semibold">Ask for changes</p>
          <p className="mt-1 text-xs text-muted">Say what to change in plain words, e.g. "make it 5 pages", "shorter text on page 3", "warmer tone", "move the products before the last page". Claude updates the pages and caption; nothing is saved until you press Save.</p>
          <textarea value={changeReq} onChange={(e) => setChangeReq(e.target.value)} rows={3} placeholder="What should change?" className={`${box} mt-3 w-full`} />
          <div className="mt-2 flex flex-wrap gap-2">
            <button onClick={revise} disabled={busy === "revise" || !changeReq.trim()} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy === "revise" ? "Updating…" : "Update"}</button>
            {prevVersion && <button onClick={() => { edit(prevVersion); setPrevVersion(null); setMsg("Back to the version before the update."); }} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold">Undo update</button>}
          </div>
        </div>

        <div className="rounded-xl border border-dashed border-brand-300 bg-brand-50/40 p-4">
          <p className="font-semibold">Rebuild from a picture</p>
          <p className="mt-1 text-xs text-muted">Upload one graphic or several (up to 10, e.g. every page of a carousel, in order). They are read together as one post. Its message is rewritten in our words and laid out in our design, over as many pages as it needs. Nothing is published until you press Publish.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className={`cursor-pointer rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white ${busy === "rebuild" ? "opacity-60" : ""}`}>{busy === "rebuild" ? "Rebuilding…" : "Upload pictures to rebuild"}<input type="file" accept="image/*" multiple className="hidden" disabled={busy === "rebuild"} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) rebuildUpload(f); }} /></label>
            <input value={rbProduct} onChange={(e) => setRbProduct(e.target.value)} placeholder="Product to feature (optional)" className={`${box} max-w-xs`} />
            <label className="flex items-center gap-2 text-sm">Fit into<input type="number" min={1} max={10} value={rbPages} onChange={(e) => setRbPages(e.target.value)} placeholder="auto" className={`${box} w-20`} />pages</label>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-white p-4">
          <p className="font-semibold">Feature products from our shop</p>
          <p className="mt-1 text-xs text-muted">After a rebuild, products that fit the topic are suggested here. Or search any product by name, brand or type (commas for several searches). Then say how many to add.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input value={sugTopic} onChange={(e) => setSugTopic(e.target.value)} onKeyDown={(e) => e.key === "Enter" && findProducts()} placeholder="Search a product, brand or type (e.g. Cicaplast, CeraVe, gentle cleanser)" className={`${box} min-w-0 flex-1`} />
            <button onClick={findProducts} disabled={busy === "suggest"} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold">{busy === "suggest" ? "Searching…" : "Search"}</button>
          </div>
          {sugs.length > 0 && (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2">How many?<input type="number" min={0} max={sugs.length} value={sugCount} onChange={(e) => setCount(e.target.value)} className={`${box} w-20`} /></label>
                <select value={sugMode} onChange={(e) => setSugMode(e.target.value as "each" | "list")} className={`${box} w-auto`}>
                  <option value="each">One page per product</option>
                  <option value="list">One list page (up to 6)</option>
                </select>
                <label className="flex items-center gap-2"><input type="checkbox" checked={sugPrice} onChange={(e) => setSugPrice(e.target.checked)} /> Show prices</label>
                <button onClick={() => addProducts()} disabled={!pickedSugs.size} className="rounded-lg bg-ink px-4 py-2 font-semibold text-white disabled:opacity-40">Add {pickedSugs.size || ""} to the post</button>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                {sugs.map((p) => (
                  <label key={p.slug} className={`flex cursor-pointer gap-2 rounded-lg border p-2 text-xs ${pickedSugs.has(p.slug) ? "border-brand-500 bg-brand-50" : "border-line"}`}>
                    <input type="checkbox" checked={pickedSugs.has(p.slug)} onChange={() => setPickedSugs((s) => { const n = new Set(s); if (n.has(p.slug)) n.delete(p.slug); else n.add(p.slug); setSugCount(String(n.size)); return n; })} />
                    {p.image && <img src={p.image} alt="" className="h-12 w-12 shrink-0 rounded object-contain" />}
                    <span className="min-w-0"><span className="block truncate font-semibold">{p.brand}</span><span className="line-clamp-2">{p.name}</span><span className="text-muted">${p.price} · {p.why}</span>
                      <button type="button" onClick={(e) => { e.preventDefault(); addProducts(p); }} className="mt-1 block font-semibold text-brand-700 underline">+ Add this one</button></span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        {d.slides.map((s, i) => (
          <div key={i} className="rounded-xl border border-line bg-white p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="font-semibold">{story ? "Story" : "Page"} {i + 1}</span>
              <select value={s.layout} onChange={(e) => editSlide(i, { layout: e.target.value as Layout })} className="ms-auto rounded-lg border border-line px-2 py-1 text-sm">{LAYOUTS.map((l) => <option key={l.v} value={l.v}>{l.label}</option>)}</select>
              <button disabled={i === 0} onClick={() => { const a = [...d.slides]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; edit({ slides: a }); }} className="rounded px-2 text-lg disabled:opacity-30" aria-label="Move up">↑</button>
              <button disabled={i === d.slides.length - 1} onClick={() => { const a = [...d.slides]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; edit({ slides: a }); }} className="rounded px-2 text-lg disabled:opacity-30" aria-label="Move down">↓</button>
              <button disabled={d.slides.length === 1} onClick={() => edit({ slides: d.slides.filter((_, j) => j !== i) })} className="rounded px-2 text-lg text-red-600 disabled:opacity-30" aria-label="Remove page">×</button>
            </div>
            <div className="grid gap-2">
              <input dir="auto" value={s.kicker} maxLength={60} onChange={(e) => editSlide(i, { kicker: e.target.value })} placeholder="Small line above the title (optional)" className={box} />
              <textarea dir="auto" value={s.title} maxLength={140} rows={2} onChange={(e) => editSlide(i, { title: e.target.value })} placeholder="Title" className={`${box} font-semibold`} />
              <textarea dir="auto" value={s.body} maxLength={600} rows={3} onChange={(e) => editSlide(i, { body: e.target.value })} placeholder="Text (optional)" className={box} />
              {s.layout === "steps" && <textarea dir="auto" value={s.items.join("\n")} rows={4} onChange={(e) => editSlide(i, { items: e.target.value.split("\n").slice(0, 6) })} placeholder={"One step or point per line (up to 6)"} className={box} />}
              <div className="flex flex-wrap items-center gap-2">
                <input value={s.image} onChange={(e) => editSlide(i, { image: e.target.value.trim() })} placeholder="Picture link (https://…) or upload →" className={`${box} min-w-0 flex-1`} />
                <label className="cursor-pointer rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:border-brand-500">{busy === `up-${i}` ? "Uploading…" : "Upload"}<input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(i, e.target.files[0])} /></label>
                {s.image && <button onClick={() => rebuild(s.image)} disabled={busy === "rebuild"} className="rounded-lg border border-brand-300 px-3 py-2 text-sm font-semibold text-brand-700 disabled:opacity-50" title="Rewrite this picture's message into our layout (replaces the pages)">Rebuild from this picture</button>}
                {s.image && <>
                  <select value={s.fit} onChange={(e) => editSlide(i, { fit: e.target.value as Slide["fit"] })} className="rounded-lg border border-line px-2 py-2 text-sm"><option value="contain">Whole picture on ivory (products)</option><option value="cover">Fill the frame (photos)</option></select>
                  <button onClick={() => editSlide(i, { image: "" })} className="text-sm text-red-600">Remove picture</button>
                </>}
              </div>
              <input dir="auto" value={s.cta} maxLength={60} onChange={(e) => editSlide(i, { cta: e.target.value })} placeholder="Button line at the bottom (optional), e.g. Shop now" className={box} />
            </div>
          </div>
        ))}
        {d.slides.length < 10 && <button onClick={() => edit({ slides: [...d.slides, blankSlide("text")] })} className="w-full rounded-xl border border-dashed border-line py-3 text-sm font-semibold hover:border-brand-500">+ Add {story ? "a story" : "a page"}</button>}
        <p className="text-xs text-muted">Rules: true price claims only (&ldquo;we match the price or cheaper&rdquo;), no medical claims, no other shops&rsquo; names, no supplier names or logos in pictures.</p>
      </div>

      <div id="studio-preview" className="min-w-0 scroll-mt-20 space-y-4 xl:sticky xl:top-4 xl:self-start">
        {d.slides.length > 1 && <p className="text-xs text-muted xl:hidden">Swipe sideways to see every page →</p>}
        <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain rounded-xl border border-line bg-gray-50 p-3 [-webkit-overflow-scrolling:touch]">
          {d.slides.map((_, i) => (
            <div key={i} className="shrink-0 snap-center">
              {prev[i]
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={prev[i]} alt={`Page ${i + 1}`} className={`${story ? "h-[440px]" : d.format === "square" ? "h-[300px]" : "h-[380px]"} max-w-none rounded-lg shadow`} />
                : <div className={`${story ? "h-[440px] w-[248px]" : d.format === "square" ? "h-[300px] w-[300px]" : "h-[380px] w-[304px]"} grid place-items-center rounded-lg bg-white text-xs text-muted`}>Drawing…</div>}
              {prev[i] && <a href={prev[i]} download={`${d.name.replace(/[^a-z0-9]+/gi, "-")}-${i + 1}.jpg`} className="mt-1 block text-center text-xs text-muted hover:underline">Download</a>}
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <label className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold">Post in
            <select value={postLang} onChange={(e) => setPostLang(e.target.value as PostLang)} className={`${box} w-auto`}>
              <option value="en">English</option>
              <option value="ar" disabled={!hasAr}>Arabic{hasAr ? "" : " (translate first)"}</option>
              <option value="both" disabled={!hasAr}>Both, as two separate posts</option>
              <option value="one" disabled={!hasAr || story}>Both in one post (English pages, then Arabic)</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button disabled={!!busy || !dirty} onClick={save} className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy === "save" ? "Saving…" : dirty ? "Save" : "Saved"}</button>
            {!onIg && <button disabled={!!busy} onClick={() => publish("ig")} className="rounded-full bg-gradient-to-r from-pink-600 to-orange-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy === "ig" ? "Publishing…" : "Publish to Instagram"}</button>}
            {!onFb && <button disabled={!!busy} onClick={() => publish("fb")} className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy === "fb" ? "Publishing…" : "Publish to Facebook"}</button>}
          </div>
          {anyLive && (
            <div className="mt-4 space-y-2 text-sm">
              <p className="font-semibold">Live</p>
              {live.ig && <p>Instagram post {live.ig.link ? <a href={live.ig.link} target="_blank" rel="noreferrer" className="text-brand-600 underline">open</a> : null} · version {live.ig.version}</p>}
              {live.igStory?.length ? <p>Instagram: {live.igStory.length} stor{live.igStory.length > 1 ? "ies" : "y"} (stories disappear after 24 hours)</p> : null}
              {live.fb && <p>Facebook post <a href={live.fb.link} target="_blank" rel="noreferrer" className="text-brand-600 underline">open</a> · version {live.fb.version}</p>}
              {live.fbStory?.length ? <p>Facebook: {live.fbStory.length} stor{live.fbStory.length > 1 ? "ies" : "y"}</p> : null}
              {live.igAr && <p>Instagram Arabic post {live.igAr.link ? <a href={live.igAr.link} target="_blank" rel="noreferrer" className="text-brand-600 underline">open</a> : null} · version {live.igAr.version}</p>}
              {live.igStoryAr?.length ? <p>Instagram Arabic: {live.igStoryAr.length} stor{live.igStoryAr.length > 1 ? "ies" : "y"}</p> : null}
              {live.fbAr && <p>Facebook Arabic post <a href={live.fbAr.link} target="_blank" rel="noreferrer" className="text-brand-600 underline">open</a> · version {live.fbAr.version}</p>}
              {live.fbStoryAr?.length ? <p>Facebook Arabic: {live.fbStoryAr.length} stor{live.fbStoryAr.length > 1 ? "ies" : "y"}</p> : null}
              <p className="text-xs text-muted">To update: change it here, then</p>
              <div className="flex flex-wrap gap-2">
                {live.fb && <button disabled={!!busy} onClick={async () => { const p = dirty ? await save() : saved; if (p) run("cap", { caption: { id: p.id } }); }} className="rounded-full border border-line px-4 py-1.5 font-semibold disabled:opacity-40">Update Facebook text only</button>}
                {onIgEn && <button disabled={!!busy} onClick={() => replace("ig")} className="rounded-full border border-line px-4 py-1.5 font-semibold disabled:opacity-40">Replace on Instagram</button>}
                {onFbEn && <button disabled={!!busy} onClick={() => replace("fb")} className="rounded-full border border-line px-4 py-1.5 font-semibold disabled:opacity-40">Replace on Facebook</button>}
                {onIgAr && <button disabled={!!busy} onClick={() => replace("ig", "ar")} className="rounded-full border border-line px-4 py-1.5 font-semibold disabled:opacity-40">Replace Arabic on Instagram</button>}
                {onFbAr && <button disabled={!!busy} onClick={() => replace("fb", "ar")} className="rounded-full border border-line px-4 py-1.5 font-semibold disabled:opacity-40">Replace Arabic on Facebook</button>}
              </div>
              <p className="text-xs text-muted">Instagram doesn&rsquo;t let apps change a picture or caption once posted, so &ldquo;Replace&rdquo; removes the old post and publishes the new version.</p>
            </div>
          )}
          {saved && <button disabled={!!busy} onClick={() => run("rm", { remove: { id: saved.id } }, "Delete this draft from the studio? Anything already published stays on Instagram and Facebook.").then(() => { setD(null); setSaved(null); })} className="mt-4 text-xs text-red-600 hover:underline">Delete from studio</button>}
          {msg && <p className="mt-3 text-sm">{msg}</p>}
        </div>
      </div>
      {/* Phones and tablets: Save and the preview/publish buttons are always one tap away. */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-line bg-white/95 px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] backdrop-blur xl:hidden">
        <button disabled={!!busy || !dirty} onClick={save} className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy === "save" ? "Saving…" : dirty ? "Save" : "Saved"}</button>
        <a href="#studio-preview" className="rounded-full border border-line px-4 py-2 text-sm font-semibold">Preview &amp; publish ↓</a>
        {msg && <span className="min-w-0 flex-1 truncate text-xs text-muted">{msg}</span>}
      </div>
      <div className="h-20 xl:hidden" />
    </div>
  );
}
