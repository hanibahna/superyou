"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/site-context";
import { ShareMenu } from "./ShareMenu";
import { VideoModal } from "./VideoModal";
import { VideoPlayer } from "./Video";

type V = { id: string; title: string; channel: string; lang?: string; related?: boolean };
const native = (c: string) => { try { return new Intl.DisplayNames([c], { type: "language" }).of(c) ?? c; } catch { return c; } };
/** The languages the videos are spoken in, English / French / Arabic first. */
const langsOf = (vs: { lang?: string }[]) => {
  const order = ["en", "fr", "ar"];
  const ks = [...new Set(vs.map((v) => v.lang).filter(Boolean) as string[])].sort((a, b) => (order.indexOf(a) + 1 || 9) - (order.indexOf(b) + 1 || 9));
  return ks.map((k) => [k, native(k)] as [string, string]);
};
type Press = { site: string; title: string; url: string; summary: string; verdict?: string; date?: string; liked?: string[]; watch?: string[]; rating?: string; author?: string; domain?: string; long?: string };
const VERDICT: Record<string, string> = { "Loved it": "bg-[#046c4e] text-white", Recommended: "bg-[#e6f4ee] text-[#046c4e]", Mixed: "bg-[#fff4e5] text-[#9a5b00]", "Not recommended": "bg-[#fdecef] text-[#9b2c50]" };

/** One expert review in a pop-up: our short summary, and a link to read it in full on the publication's site. */
function PressModal({ r, i, onClose }: { r: Press; i: number; onClose: () => void }) {
  const t = useT();
  const [full, setFull] = useState(false);
  // This review on our own page: the product page opens straight on it.
  const link = typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}?review=${i + 1}` : "";
  const by = [r.author, r.site].filter(Boolean).join(", ");
  const shortText = `⭐ ${r.title}\n${by}${r.rating ? ` · ${r.rating}` : ""}\n\n${r.summary}\n\n${link}`;
  const longText = `⭐ ${r.title}\n${by}${r.rating ? ` · ${r.rating}` : ""}${r.date ? ` · ${r.date}` : ""}\n\n${r.long || r.summary}${r.liked?.length ? `\n\n✓ ${r.liked.join("\n✓ ")}` : ""}${r.watch?.length ? `\n\n! ${r.watch.join("\n! ")}` : ""}\n\n${t("Summary by SuperYou")} · ${link}`;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={r.title} onClick={onClose} className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-0 md:items-center md:p-6">
      <div onClick={(e) => e.stopPropagation()} className="sheet-up relative max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl md:rounded-2xl">
        <button onClick={onClose} aria-label={t("Close")} className="absolute end-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-[#f2f2f2]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d13f74]">{r.site}</p>
        <h3 className="mt-1 pe-10 text-lg font-bold leading-snug">{r.title}</h3>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          <dt className="text-muted">{t("Publication")}</dt><dd className="font-semibold">{r.site}</dd>
          {r.author && <><dt className="text-muted">{t("Written by")}</dt><dd className="font-semibold">{r.author}</dd></>}
          {r.domain && <><dt className="text-muted">{t("Website")}</dt><dd className="font-semibold">{r.domain}</dd></>}
        </dl>
        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
          {r.verdict && <span className={`rounded-full px-2 py-0.5 font-bold ${VERDICT[r.verdict] ?? "bg-[#f2f2f2]"}`}>{t(r.verdict)}</span>}
          {r.rating && <span className="rounded-full bg-[#fff4e5] px-2 py-0.5 font-bold text-[#9a5b00]">★ {r.rating}</span>}
          {r.date && <span className="rounded-full bg-[#f2f2f2] px-2 py-0.5 font-medium text-muted">{r.date}</span>}
        </div>
        {r.long && (
          <div className="mt-3 inline-flex rounded-full bg-[#f2f2f2] p-1 text-xs font-semibold">
            <button type="button" onClick={() => setFull(false)} className={`rounded-full px-3 py-1 ${!full ? "bg-white shadow" : ""}`}>{t("Short")}</button>
            <button type="button" onClick={() => setFull(true)} className={`rounded-full px-3 py-1 ${full ? "bg-white shadow" : ""}`}>{t("Full review")}</button>
          </div>
        )}
        {full && r.long ? (
          <div className="sp-in mt-3 space-y-2 text-sm leading-relaxed">{r.long.split(/\n+/).map((x, k) => <p key={k}>{x}</p>)}</div>
        ) : (
          r.summary && <p className="mt-3 text-sm leading-relaxed">{r.summary}</p>
        )}
        {!!r.liked?.length && (
          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#046c4e]">{t("What they liked")}</p>
            <ul className="mt-1.5 space-y-1 text-sm">{r.liked.map((x) => <li key={x} className="flex gap-2"><span className="text-[#046c4e]">✓</span><span>{x}</span></li>)}</ul>
          </div>
        )}
        {!!r.watch?.length && (
          <div className="mt-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#9a5b00]">{t("Good to know")}</p>
            <ul className="mt-1.5 space-y-1 text-sm">{r.watch.map((x) => <li key={x} className="flex gap-2"><span className="text-[#9a5b00]">!</span><span>{x}</span></li>)}</ul>
          </div>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <ShareMenu text={shortText} label={t("Share short")} align="start" />
          <ShareMenu text={longText} label={t("Share full")} align="end" />
        </div>
        {r.long && !full && <button onClick={() => setFull(true)} className="mt-2 w-full rounded-full border-2 border-ink py-2.5 text-sm font-semibold">{t("Read the full review here")}</button>}
        <button onClick={onClose} className="mt-2 w-full rounded-full bg-ink py-3 text-sm font-semibold text-white">{t("Back to the product")}</button>
        <p className="mt-2 text-center text-[11px] text-muted">{t("Written by SuperYou from the review by")} {by}. <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{t("Source")}</a></p>
      </div>
    </div>
  );
}

type Guide = { steps: string[]; when: string; goodFor: string; cautions: string[]; source?: string };

/** "How to use", always open and highlighted on the product page: the stored AI guide for this exact
 * product (or the maker's directions), tips for this kind of product, and videos of this exact product. */
type Ours = { id: string; url: string; title: string; thumbnail: string };

export function HowToUse({ slug, how, tips, initialGuide, ours = [] }: { slug: string; name: string; brand: string; how: string; tips: string[]; initialGuide?: Guide | null; ours?: Ours[] }) {
  const t = useT();
  const box = useRef<HTMLElement>(null);
  const [guide, setGuide] = useState<Guide | null | undefined>(initialGuide ?? undefined);
  const [videos, setVideos] = useState<V[] | null>(null);
  const [playing, setPlaying] = useState("");
  const [vlang, setVlang] = useState<string>("");
  // One open at a time: videos open by default; opening How to use closes them, and the other way round.
  const [sec, setSec] = useState<"videos" | "how" | "press" | "ours" | null>("videos");
  const [mine, setMine] = useState<Ours | null>(null);
  const [press, setPress] = useState<Press[] | null>(null);
  const [reading, setReading] = useState<Press | null>(null);
  const open = sec === "how";
  const setOpen = (f: (o: boolean) => boolean) => setSec((cur) => (f(cur === "how") ? "how" : null));
  useEffect(() => {
    const h = () => { setSec("how"); setTimeout(() => box.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
    window.addEventListener("open-howto", h);
    return () => window.removeEventListener("open-howto", h);
  }, []);
  useEffect(() => {
    if (guide === undefined) fetch(`/api/products/guide/?slug=${encodeURIComponent(slug)}`).then((r) => r.json()).then((d) => setGuide(d.guide ?? null)).catch(() => setGuide(null));
    fetch(`/api/products/press/?slug=${encodeURIComponent(slug)}`).then((r) => r.json()).then((d) => {
      const list: Press[] = d.reviews ?? [];
      setPress(list);
      // A shared link (?review=2) opens that review straight away.
      const n = Number(new URLSearchParams(window.location.search).get("review"));
      if (n > 0 && list[n - 1]) { setReading(list[n - 1]); setSec("press"); }
    }).catch(() => setPress([]));
    fetch(`/api/products/videos/?slug=${encodeURIComponent(slug)}&v=7`).then((r) => r.json()).then((d) => setVideos(d.videos ?? [])).catch(() => setVideos([]));
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const steps = guide?.steps?.length ? guide.steps : [];
  if (guide !== undefined && !steps.length && !how && !tips.length && videos !== null && !videos.length && !press?.length) return null;
  return (
    <>
    <section ref={box} id="how-to-use" aria-labelledby="howto-h" className="mt-3 scroll-mt-28 rounded-2xl border-2 border-[#d13f74]/40 bg-gradient-to-br from-[#fdeef3] to-white p-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="howto-body" className="flex w-full items-center gap-3 text-start">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#d13f74] text-white" aria-hidden>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9" /></svg>
        </span>
        <span className="flex-1">
          <span id="howto-h" className="block text-lg font-bold">{t("How to use")}</span>
          <span className="block text-xs text-muted">{[steps.length ? `${steps.length} ${t("steps")}` : "", tips.length || guide?.cautions?.length ? t("tips") : ""].filter(Boolean).join(" · ") || t("Directions and tips")}</span>
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <div id="howto-body" hidden={!open}>
      {guide?.when && <p className="mt-3 inline-block rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#d13f74] ring-1 ring-[#d13f74]/30">{guide.when}</p>}
      {guide?.goodFor && <p className="mt-2 text-sm text-muted">{guide.goodFor}</p>}

      {guide === undefined && !how ? (
        <div className="mt-3 space-y-2" aria-hidden><div className="skeleton h-4 w-11/12 rounded" /><div className="skeleton h-4 w-9/12 rounded" /><div className="skeleton h-4 w-10/12 rounded" /></div>
      ) : steps.length ? (
        <ol className="mt-3 space-y-2">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-white">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      ) : how ? (
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{how}</p>
      ) : null}

      {(tips.length > 0 || !!guide?.cautions?.length) && (
        <ul className="mt-4 space-y-1.5 rounded-2xl bg-white/80 p-3 text-sm">
          {tips.map((x) => <li key={x} className="flex gap-2"><span aria-hidden className="text-[#d13f74]">✦</span><span>{x}</span></li>)}
          {guide?.cautions?.map((x) => <li key={x} className="flex gap-2"><span aria-hidden>⚠︎</span><span>{x}</span></li>)}
        </ul>
      )}

      <p className="mt-3 text-[11px] text-muted">{steps.length ? (guide?.source ? `${t("Based on the manufacturer's directions")} (${guide.source}), ${t("formatted by SuperYou AI. Always read the label.")}` : t("Formatted by SuperYou AI from this product's details. Always read the label.")) : t("Always read the label; ask our pharmacist if unsure.")}</p>
      </div>
    </section>
    {playing && <VideoModal id={playing} title={videos?.find((v) => v.id === playing)?.title ?? "Video"} lang={videos?.find((v) => v.id === playing)?.lang} onClose={() => setPlaying("")} />}
    {videos === null && (
      <p className="mt-3 flex items-center gap-2 rounded-2xl border-2 border-line bg-white p-3 text-xs text-muted" aria-live="polite">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden />{t("Looking for videos of this exact product…")}
      </p>
    )}
    {reading && <PressModal r={reading} i={Math.max(0, press?.indexOf(reading) ?? 0)} onClose={() => setReading(null)} />}
    {press && press.length > 0 && (
      <section aria-labelledby="press-h" className="mt-3 rounded-2xl border-2 border-line bg-white p-3">
        <button type="button" onClick={() => setSec((c) => (c === "press" ? null : "press"))} aria-expanded={sec === "press"} aria-controls="press-body" className="flex w-full items-center gap-3 text-start">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#d13f74] text-white" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h12v16H6a2 2 0 01-2-2V4z" /><path d="M16 8h4v10a2 2 0 01-2 2" /><path d="M8 8h4M8 12h4M8 16h4" /></svg>
          </span>
          <span className="flex-1">
            <span id="press-h" className="block text-lg font-bold">{t("Expert reviews")}</span>
            <span className="block text-xs text-muted">{press.length} · {[...new Set(press.map((r) => r.site))].slice(0, 3).join(" · ")}</span>
          </span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className={`shrink-0 transition-transform ${sec === "press" ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
        </button>
        <ul id="press-body" hidden={sec !== "press"} className="mt-3 divide-y divide-line">
          {press.map((r) => (
            <li key={r.url}>
              <button type="button" onClick={() => setReading(r)} className="flex w-full items-start gap-3 py-2.5 text-start hover:bg-[#faf7f8]">
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#d13f74]">{r.site}</span>
                  <span className="mt-0.5 line-clamp-2 block text-sm font-semibold leading-snug">{r.title}</span>
                </span>
                {r.verdict && <span className={`mt-1 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${VERDICT[r.verdict] ?? "bg-[#f2f2f2]"}`}>{t(r.verdict)}</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>
    )}
    {videos && videos.length > 0 && (
      <section aria-labelledby="videos-h" className="mt-3 rounded-2xl border-2 border-line bg-white p-3">
        <button type="button" onClick={() => setSec((c) => (c === "videos" ? null : "videos"))} aria-expanded={sec === "videos"} aria-controls="videos-body" className="flex w-full items-center gap-3 text-start">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-white" aria-hidden><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
          <span className="flex-1">
            <span id="videos-h" className="block text-lg font-bold">{t("Videos")}</span>
            <span className="block text-xs text-muted">{videos.length} {videos.length === 1 ? t("video of this product") : t("videos of this product")} · {langsOf(videos).map(([, l]) => l).join(" · ") || t("independent creators")}</span>
          </span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className={`shrink-0 transition-transform ${sec === "videos" ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
        </button>
        <div id="videos-body" hidden={sec !== "videos"}>
          {(() => {
            const langs = langsOf(videos);
            const cur = vlang && langs.some(([k]) => k === vlang) ? vlang : langs[0]?.[0] ?? "";
            const shown = cur ? videos.filter((v) => v.lang === cur) : videos;
            return (
              <>
                {langs.length > 1 && (
                  <div role="tablist" aria-label={t("Video language")} className="mt-3 flex gap-2">
                    {langs.map(([k, label]) => (
                      <button key={k} role="tab" aria-selected={cur === k} onClick={() => setVlang(k)} lang={k} className={`min-h-[36px] rounded-full px-3 text-xs font-semibold ${cur === k ? "bg-ink text-white" : "bg-[#f6f1f3]"}`}>
                        {label} ({videos.filter((v) => v.lang === k).length})
                      </button>
                    ))}
                  </div>
                )}
                {langs.length === 1 && <p className="mt-2 text-xs font-semibold text-muted" lang={langs[0][0]}>{langs[0][1]}</p>}
                <div className="mt-3 grid grid-cols-2 items-start gap-2 sm:grid-cols-3">
                  {shown.slice(0, 3).map((v) => (
                    <div key={v.id} className="relative">
                    <button onClick={() => setPlaying(v.id)} aria-label={`${t("Play")}: ${v.title}`} className="group flex w-full flex-col items-stretch justify-start text-start" dir={v.lang === "ar" ? "rtl" : undefined}>
                      <span className="relative block aspect-video overflow-hidden rounded-xl bg-black">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100" />
                        <span className="absolute inset-0 grid place-items-center"><span className="grid h-8 w-8 place-items-center rounded-full bg-white/95 shadow"><svg width="12" height="12" viewBox="0 0 24 24" fill="#2e2229" aria-hidden><path d="M8 5v14l11-7z" /></svg></span></span>
                      </span>
                      <span className="mt-1 line-clamp-2 block min-h-[2.5em] text-[11px] font-medium leading-tight" lang={v.lang}>{v.related && <b className="me-1 rounded bg-[#f6f1f3] px-1 text-[9px] uppercase">{t("Related")}</b>}{v.title}</span>
                      {v.channel && <span className="block truncate text-[10px] text-muted">{v.channel}</span>}
                    </button>
                    <ShareMenu className="absolute end-1 top-1 z-10" size={26} text={`🎬 ${v.title}\nhttps://youtu.be/${v.id}${typeof window !== "undefined" ? `\n${window.location.href.split("#")[0]}` : ""}`} />
                    </div>
                  ))}
                </div>
              </>
            );
          })()}
          <p className="mt-3 rounded-xl bg-[#f6f1f3] p-2.5 text-[11px] leading-snug text-muted">{t("Disclaimer: these videos are made by independent creators on YouTube, not by SuperYou or the brand, and are shown for information only. Opinions, claims and results in them are the creators' own and may not apply to you. Always follow the product label and directions, patch-test new products, and ask our pharmacist or your doctor if you're unsure. SuperYou isn't responsible for third-party content.")}</p>
        </div>
      </section>
    )}
    {ours.length > 0 && (
      <section aria-labelledby="ours-h" className="mt-3 rounded-2xl border-2 border-line bg-white p-3">
        <button type="button" onClick={() => setSec((c) => (c === "ours" ? null : "ours"))} aria-expanded={sec === "ours"} aria-controls="ours-body" className="flex w-full items-center gap-3 text-start">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#d13f74] text-white" aria-hidden><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
          <span className="flex-1">
            <span id="ours-h" className="block text-lg font-bold">{t("From our TikTok")}</span>
            <span className="block text-xs text-muted">{ours.length} {ours.length === 1 ? t("pharmacist tip about this product") : t("pharmacist tips about this product")}</span>
          </span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className={`shrink-0 transition-transform ${sec === "ours" ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
        </button>
        <div id="ours-body" hidden={sec !== "ours"}>
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {ours.map((v) => (
              <button key={v.id} onClick={() => setMine(v)} aria-label={`${t("Play")}: ${cleanCaption(v.title)}`} className="group relative aspect-[9/16] w-28 shrink-0 overflow-hidden rounded-xl bg-ink text-start text-white sm:w-32">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-90 transition group-hover:opacity-100" />}
                <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent" />
                <span className="absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-ink shadow">▶</span>
                <span className="absolute inset-x-2 bottom-2 line-clamp-2 text-[11px] font-semibold leading-tight">{cleanCaption(v.title)}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    )}
    {mine && (
      <div className="fixed inset-0 z-[60] grid place-items-center bg-black/80 p-4" onClick={() => setMine(null)}>
        <div className="relative aspect-[9/16] w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
          <VideoPlayer url={mine.url} autoplay title={cleanCaption(mine.title)} className="rounded-xl bg-black" />
          <button onClick={() => setMine(null)} className="absolute -top-10 end-0 text-sm font-semibold text-white">{t("Close")} ✕</button>
        </div>
      </div>
    )}
    </>
  );
}

/** "#retinol#retinal#tretinoin" → "Retinol · Retinal": captions made only of hashtags read as short labels. */
function cleanCaption(s: string) {
  const text = s.replace(/#[\p{L}\d_]+/gu, " ").replace(/\s+/g, " ").trim();
  if (text.length >= 8) return text;
  const tags = (s.match(/#[\p{L}\d_]+/gu) ?? []).slice(0, 3).map((x) => x.slice(1)).map((x) => x.charAt(0).toUpperCase() + x.slice(1));
  return tags.join(" · ") || s;
}
