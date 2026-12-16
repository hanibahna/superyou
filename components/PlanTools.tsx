"use client";

import { useState } from "react";
import type { Plan } from "@/lib/plan-types";
import { useT } from "@/lib/site-context";

type Saved = { id: string; link: string; workbook: string; email: boolean; whatsapp: boolean; waText: string };

/**
 * Keep a routine: send it by email or WhatsApp, download the tracking workbook (Excel), or share it.
 * Works for the workout & supplement plan, the skin routine finder and SuperScan. `plan` is built when needed
 * so it always matches what the shopper sees. With `savedId` (on /plans/<id>/) nothing new is saved.
 */
export function PlanTools({ plan, savedId, compact = false, className = "" }: { plan: () => Plan; savedId?: string; compact?: boolean; className?: string }) {
  const t = useT();
  const [f, setF] = useState({ name: "", phone: "", email: "", consent: true });
  const [busy, setBusy] = useState<"" | "send" | "book" | "wa">("");
  const [done, setDone] = useState<Saved | null>(null);
  const [err, setErr] = useState("");
  const inApp = typeof navigator !== "undefined" && /SuperYouApp/i.test(navigator.userAgent);

  const save = async (withContact: boolean): Promise<Saved | null> => {
    if (savedId && !withContact) return { id: savedId, link: `/plans/${savedId}/`, workbook: `/api/plans/${savedId}/workbook/`, email: false, whatsapp: false, waText: "" };
    const r = await fetch("/api/plans/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: plan(), ...(withContact ? f : {}) }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setErr(d.error ?? t("Please try again")); return null; }
    return d as Saved;
  };
  const abs = (p: string) => new URL(p, window.location.origin).toString();
  const waOpen = (s: Saved, to?: string) => {
    const text = s.waText || `${plan().title}\n${abs(s.link)}\n\n${t("Tracking workbook")}: ${abs(s.workbook)}`;
    const num = (to ?? "").replace(/\D/g, "").replace(/^0/, "");
    const intl = num ? (num.startsWith("961") ? num : `961${num}`) : "";
    window.open(`https://wa.me/${intl}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  const send = async () => {
    setBusy("send"); setErr("");
    const s = await save(true);
    setBusy("");
    if (!s) return;
    setDone(s);
    // Not sent from our number (yet): open WhatsApp with the routine typed in, to the shopper's own number.
    if (f.phone && !s.whatsapp) waOpen(s, f.phone);
  };
  const workbook = async () => {
    setBusy("book"); setErr("");
    const s = done ?? (await save(false));
    setBusy("");
    if (!s) return;
    if (!done && !savedId) setDone({ ...s, email: false, whatsapp: false });
    window.location.href = s.workbook;
  };
  const share = async () => {
    setBusy("wa"); setErr("");
    const s = done ?? (await save(false));
    setBusy("");
    if (s) waOpen(s);
  };

  const box = "min-h-[46px] w-full rounded-xl border border-line px-3 text-base outline-none focus:border-ink md:text-sm";
  const btn = "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-40";
  return (
    <div className={`rounded-2xl border border-line bg-white p-5 ${className}`}>
      <p className="font-semibold">{t("Keep your routine")}</p>
      <p className="mt-1 text-sm text-muted">{t("Get it by email or WhatsApp, and track your progress in a workbook: ticks for every day, your numbers week by week.")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={workbook} disabled={!!busy} className={`${btn} bg-ink text-white`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
          {busy === "book" ? t("Preparing…") : t("Download tracking workbook (Excel)")}
        </button>
        <button onClick={share} disabled={!!busy} className={`${btn} bg-[#25D366] text-white`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 20l1.3-3.9A8 8 0 1112 20a8 8 0 01-3.9-1z" /></svg>
          {busy === "wa" ? t("Opening…") : t("Share on WhatsApp")}
        </button>
      </div>
      {inApp && <p className="mt-2 text-xs text-muted">{t("The workbook opens in Numbers, Excel or Google Sheets.")}</p>}
      {!compact && (done && (done.email || done.whatsapp || f.phone) ? (
        <p className="mt-4 rounded-xl bg-green-50 p-3 text-sm">
          <b>{t("Saved ✓")}</b> {done.email ? t("Sent to your email, with the workbook attached.") : ""} {done.whatsapp ? t("Sent to your WhatsApp.") : f.phone ? t("WhatsApp is open with your routine: send it to yourself to keep it.") : ""}{" "}
          <a href={done.link} className="font-semibold underline">{t("Open my saved routine")}</a>
        </p>
      ) : (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm font-semibold">{t("Send it to me")}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <input aria-label={t("Your name")} placeholder={t("Your name")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={box} />
            <input aria-label={t("WhatsApp number")} inputMode="tel" autoComplete="tel" placeholder={t("WhatsApp number")} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={box} />
            <input aria-label={t("Email")} type="email" autoComplete="email" placeholder={t("Email")} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={box} />
          </div>
          <label className="mt-2 flex items-start gap-2 text-xs text-muted">
            <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[#a94468]" />
            {t("I agree to get my routine from SuperYou by WhatsApp or email. Reply STOP any time.")}
          </label>
          <button onClick={send} disabled={!!busy || (!f.phone && !f.email) || !f.consent} className={`${btn} mt-3 w-full bg-ink text-white sm:w-auto`}>{busy === "send" ? t("Sending…") : t("Send me my routine")}</button>
        </div>
      ))}
      {err && <p className="mt-2 text-sm text-sale">{err}</p>}
    </div>
  );
}
