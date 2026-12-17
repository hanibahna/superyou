"use client";

import Link from "next/link";
import { useState } from "react";

const KINDS = [["pharmacy", "Pharmacy"], ["beauty", "Beauty store"], ["brand", "Brand or distributor"], ["sports", "Sports nutrition store"]] as const;
const inp = "mt-1 w-full rounded-lg border border-[#a6a6a6] px-3 py-2.5 text-sm outline-none focus:border-[#e77600] focus:ring-2 focus:ring-[#e77600]/30";

/** Step 1 of selling: create the seller account (the rest is done in Seller Central). */
export function SellerSignup() {
  const [f, setF] = useState({ business: "", name: "", email: "", phone: "", password: "", kind: "pharmacy", city: "" });
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const r = await fetch("/api/seller/signup/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, accept }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setBusy(false); return setErr(j.error ?? "Something went wrong, please try again."); }
    location.href = j.next ?? "/seller/";
  };
  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-white p-5 shadow-sm md:p-6">
      <h2 className="text-xl font-bold">Create your seller account</h2>
      <p className="text-sm text-muted">Free. Takes about 10 minutes with your licence at hand.</p>
      <div className="mt-4 grid gap-3">
        <label className="text-sm font-semibold">Business name<input required value={f.business} onChange={set("business")} className={inp} placeholder="As customers will see it" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-semibold">Type<select value={f.kind} onChange={set("kind")} className={inp}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="text-sm font-semibold">City / area<input required value={f.city} onChange={set("city")} className={inp} /></label>
        </div>
        <label className="text-sm font-semibold">Your name<input required value={f.name} onChange={set("name")} className={inp} autoComplete="name" /></label>
        <label className="text-sm font-semibold">Email<input required type="email" value={f.email} onChange={set("email")} className={inp} autoComplete="email" /></label>
        <label className="text-sm font-semibold">Mobile / WhatsApp<input required type="tel" value={f.phone} onChange={set("phone")} className={inp} autoComplete="tel" /></label>
        <label className="text-sm font-semibold">Password<input required type="password" minLength={8} value={f.password} onChange={set("password")} className={inp} autoComplete="new-password" placeholder="At least 8 characters" /></label>
      </div>
      <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" required checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1" /><span>I have read and accept the <Link href="/policies/seller-agreement/" target="_blank" className="font-semibold text-[#007185] hover:underline">Seller Agreement</Link>, the <Link href="/policies/returns/" target="_blank" className="text-[#007185] hover:underline">returns policy</Link> and the <Link href="/policies/guarantee/" target="_blank" className="text-[#007185] hover:underline">SuperYou Guarantee</Link>.</span></label>
      {err && <p className="mt-3 text-sm text-sale">{err}</p>}
      <button disabled={busy || !accept} className="mt-4 w-full rounded-lg bg-[#ffd814] py-3 font-semibold text-ink shadow-sm hover:bg-[#f7ca00] disabled:opacity-60">{busy ? "Creating…" : "Create account and continue"}</button>
      <p className="mt-3 text-center text-sm">Already selling? <Link href="/seller/login/" className="font-semibold text-[#007185] hover:underline">Sign in to Seller Central</Link></p>
    </form>
  );
}
