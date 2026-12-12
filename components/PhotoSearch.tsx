"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { cleanName } from "@/lib/data/catalog";
import { money } from "@/lib/format";
import { imgUrl } from "@/lib/img";
import { useSettings, useT } from "@/lib/site-context";

type Hit = { slug: string; name: string; brand: string; price: number; image?: string; inStock: boolean };
type Res = { seen: { brand: string; product: string; variant: string } | null; products: Hit[]; query: string };

// Shrink the photo in the browser before sending (fast on mobile data, nothing big leaves the phone).
async function shrink(file: File, side = 1280): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("bad");
  const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

/** Camera button: take or pick a photo of a product and find it in the shop. */
export function PhotoSearch({ className = "" }: { className?: string }) {
  const tx = useT();
  const wa = useSettings().store.whatsapp;
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shot, setShot] = useState("");
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState("");

  const pick = async (f?: File) => {
    if (!f) return;
    setOpen(true); setBusy(true); setRes(null); setErr("");
    try {
      const image = await shrink(f);
      setShot(image);
      const r = await fetch("/api/search/photo/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "");
      setRes(d);
    } catch (e) { setErr((e as Error).message || tx("We couldn't read the photo, please try again.")); } finally { setBusy(false); }
  };

  const close = () => { setOpen(false); setShot(""); setRes(null); setErr(""); };
  const label = res?.seen ? [res.seen.brand, res.seen.product, res.seen.variant].filter(Boolean).join(" · ") : "";

  return (
    <>
      <button type="button" onClick={() => input.current?.click()} aria-label={tx("Search with a photo")} title={tx("Search with a photo")} className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-brand-600 hover:bg-brand-50 ${className}`}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></svg>
      </button>
      <input ref={input} type="file" aria-label={tx("Search with a photo")} tabIndex={-1} accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; pick(f); }} />
      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 sm:items-center" onClick={close}>
          <div onClick={(e) => e.stopPropagation()} className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 text-ink shadow-xl sm:rounded-2xl" role="dialog" aria-modal="true" aria-label={tx("Search with a photo")}>
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {shot && <img src={shot} alt="" className="h-16 w-16 rounded-lg object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="font-bold">{busy ? tx("Looking for it…") : res?.products.length ? tx("Found in our shop") : tx("Search with a photo")}</p>
                {label && <p className="truncate text-sm text-muted">{label}</p>}
              </div>
              <button onClick={close} className="grid h-9 w-9 place-items-center rounded-full bg-[#f2f2f2]" aria-label={tx("Close")}>✕</button>
            </div>
            {busy && <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-[#f2f2f2]"><div className="h-full w-1/3 animate-pulse rounded-full bg-brand-500" /></div>}
            {err && <p className="mt-4 text-sm text-red-600">{err}</p>}
            {res && (
              res.products.length ? (
                <ul className="mt-4 divide-y divide-line">
                  {res.products.map((p) => (
                    <li key={p.slug}>
                      <Link href={`/product/${p.slug}/`} onClick={close} className="flex items-center gap-3 py-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.image ? <img src={imgUrl(p.image, 128)} alt="" className="h-14 w-14 shrink-0 rounded-lg object-contain" /> : <span className="h-14 w-14 shrink-0 rounded-lg bg-[#f2f2f2]" />}
                        <span className="min-w-0 flex-1 text-sm"><span className="block font-semibold">{p.brand}</span><span className="line-clamp-2">{cleanName(p.name)}</span></span>
                        <span className="text-end text-sm font-bold">{money(p.price)}{!p.inStock && <span className="block text-xs font-normal text-muted">{tx("Out of stock")}</span>}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm">{res.seen ? tx("We don't seem to have this one. Message us on WhatsApp and we'll find it or suggest the closest match.") : tx("We couldn't recognise a product. Try again with the front of the pack, close up and in good light.")}</p>
              )
            )}
            {!busy && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={() => input.current?.click()} className="rounded-full bg-brand-600 px-4 py-2 text-sm font-bold text-white">{tx("Take another photo")}</button>
                {res?.query && res.products.length > 0 && <Link href={`/shop/?q=${encodeURIComponent(res.query)}`} onClick={close} className="rounded-full border border-line px-4 py-2 text-sm font-semibold">{tx("See all results")}</Link>}
                {res && !res.products.length && res.seen && <a href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hi! Do you have ${label}?`)}`} target="_blank" rel="noreferrer" className="rounded-full bg-[#25D366] px-4 py-2 text-sm font-bold text-white">WhatsApp</a>}
              </div>
            )}
            <p className="mt-3 text-xs text-muted">{tx("Tip: photograph the front of the pack or the barcode. Your photo is only used for this search.")}</p>
          </div>
        </div>
      )}
    </>
  );
}
