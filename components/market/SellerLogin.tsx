"use client";

import Link from "next/link";
import { useState } from "react";

export function SellerLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/seller/login/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setBusy(false); return setErr(j.error ?? "Something went wrong, please try again."); }
    location.href = "/seller/";
  };
  const inp = "mt-1 w-full rounded-lg border border-[#a6a6a6] px-3 py-2.5 text-sm outline-none focus:border-[#e77600] focus:ring-2 focus:ring-[#e77600]/30";
  return (
    <div className="w-full max-w-sm">
      <p className="text-center text-xl font-black tracking-[0.2em]">SUPERYOU <span className="text-sm font-semibold tracking-normal text-muted">seller central</span></p>
      <form onSubmit={submit} className="mt-4 rounded-2xl border border-line bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <label className="mt-4 block text-sm font-semibold">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inp} autoComplete="email" /></label>
        <label className="mt-3 block text-sm font-semibold">Password<input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={inp} autoComplete="current-password" /></label>
        {err && <p className="mt-3 text-sm text-sale">{err}</p>}
        <button disabled={busy} className="mt-4 w-full rounded-lg bg-[#ffd814] py-2.5 font-semibold hover:bg-[#f7ca00] disabled:opacity-60">{busy ? "…" : "Sign in"}</button>
        <p className="mt-3 text-xs text-muted">Forgot your password? <button type="button" onClick={async () => { if (!email) return setSent("Type your email above first."); await fetch("/api/seller/login/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, forgot: true }) }).catch(() => null); setSent("Request sent. The SuperYou team will send you a sign-in link."); }} className="font-semibold text-[#007185] underline">Send me a sign-in link</button>{sent ? ` · ${sent}` : ""}</p>
      </form>
      <div className="mt-6 text-center text-sm text-muted">New to SuperYou?</div>
      <Link href="/sell/" className="mt-2 block rounded-lg border border-line bg-white py-2.5 text-center text-sm font-semibold shadow-sm hover:bg-[#f7f7f7]">Create your seller account</Link>
    </div>
  );
}
