"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { floatMode } from "@/lib/floating";
import { useT } from "@/lib/site-context";

// Phones: one Help button instead of two stacked ones (WhatsApp and Ask AI), so less of the page is covered.
// It opens a small choice: a pharmacist on WhatsApp, or the AI advisor. Desktop keeps the two buttons.
export function HelpButton({ aiName }: { aiName: string }) {
  const t = useT();
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open]);
  // Tucks away while scrolling down (it was covering product cards), comes back on scroll up or stop.
  const [hide, setHide] = useState(false);
  useEffect(() => {
    let last = window.scrollY, t: ReturnType<typeof setTimeout> | undefined;
    const on = () => {
      const y = window.scrollY;
      if (y > last + 4 && y > 200) setHide(true);
      else if (y < last - 4) setHide(false);
      last = y;
      clearTimeout(t);
      t = setTimeout(() => setHide(false), 1200);
    };
    addEventListener("scroll", on, { passive: true });
    return () => (removeEventListener("scroll", on), clearTimeout(t));
  }, []);
  if (floatMode(path) !== "all") return null;
  const pick = (ev: string) => { setOpen(false); window.dispatchEvent(new Event(ev)); };
  return (
    <div className="md:hidden">
      {open && <button aria-label={t("Close")} onClick={() => setOpen(false)} className="fixed inset-0 z-[41] bg-black/20" />}
      {open && (
        <div role="menu" className="fixed bottom-[calc(9.5rem+env(safe-area-inset-bottom))] end-3 z-[42] w-64 overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-2xl">
          <button role="menuitem" onClick={() => pick("open-wa-chat")} className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3 text-start text-[15px] font-semibold hover:bg-[#f2f0f1]">
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#25D366] text-white">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.1 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l2 .9c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z" /></svg>
            </span>
            <span>{t("Ask a pharmacist on WhatsApp")}</span>
          </button>
          <button role="menuitem" onClick={() => pick("open-advisor")} className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3 text-start text-[15px] font-semibold hover:bg-[#f2f0f1]">
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-white">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>
            </span>
            <span>{t("Ask")} {aiName}</span>
          </button>
        </div>
      )}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={t("Help")}
        className={`fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] end-3 z-[42] grid h-11 w-11 place-items-center rounded-full bg-ink text-base font-bold text-white shadow-lg transition duration-300 ${hide && !open ? "pointer-events-none translate-y-4 opacity-0" : ""}`}
      >
        <span aria-hidden>{open ? "✕" : "?"}</span>
      </button>
    </div>
  );
}
