"use client";

import { useState } from "react";

const CATS = ["Skincare", "Suncare", "Make-up", "Hair", "Body", "Fragrance", "Baby & mom", "Supplements", "Sports nutrition", "Health & medical", "Oral care", "Men"];
const KINDS = [["pharmacy", "Pharmacy"], ["beauty", "Beauty store"], ["brand", "Brand or distributor"], ["sports", "Sports nutrition store"]] as const;

const read = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(f); });

export function SellForm() {
  const [f, setF] = useState({ business: "", legalName: "", kind: "pharmacy", licence: "", vat: "", contact: "", phone: "", email: "", city: "", address: "", catalogueSize: "", message: "" });
  const [cats, setCats] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (files.some((x) => x.size > 1.5 * 1024 * 1024)) return setErr("Each document must be under 1.5 MB.");
    setState("busy");
    const docs = await Promise.all(files.slice(0, 3).map(async (x) => ({ name: x.name, type: x.type, data: await read(x) })));
    const r = await fetch("/api/seller/apply/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, categories: cats, docs }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setState(""); return setErr(j.error ?? "Something went wrong, please try again."); }
    setState("done");
  };
  if (state === "done") return <p className="mt-4 rounded-2xl bg-[#ecfdf3] p-5 font-semibold text-[#046c4e]">✓ Thank you. Your application is in. We&apos;ll contact you within 2 working days.</p>;
  const inp = "mt-1 w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-ink";
  return (
    <form onSubmit={submit} className="mt-4 grid max-w-3xl gap-4 md:grid-cols-2">
      <label className="text-sm">Business name *<input required value={f.business} onChange={set("business")} className={inp} /></label>
      <label className="text-sm">Type of business *<select value={f.kind} onChange={set("kind")} className={inp}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="text-sm">Registered company name<input value={f.legalName} onChange={set("legalName")} className={inp} /></label>
      <label className="text-sm">Pharmacy licence or commercial register no.<input value={f.licence} onChange={set("licence")} className={inp} /></label>
      <label className="text-sm">VAT number (if registered)<input value={f.vat} onChange={set("vat")} className={inp} /></label>
      <label className="text-sm">Contact person *<input required value={f.contact} onChange={set("contact")} className={inp} /></label>
      <label className="text-sm">Mobile / WhatsApp *<input required type="tel" value={f.phone} onChange={set("phone")} className={inp} /></label>
      <label className="text-sm">Email *<input required type="email" value={f.email} onChange={set("email")} className={inp} /></label>
      <label className="text-sm">City / area *<input required value={f.city} onChange={set("city")} className={inp} /></label>
      <label className="text-sm">Pick-up address *<input required value={f.address} onChange={set("address")} className={inp} /></label>
      <div className="text-sm md:col-span-2">What do you sell?
        <div className="mt-2 flex flex-wrap gap-2">{CATS.map((c) => <button type="button" key={c} onClick={() => setCats(cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c])} className={`rounded-full border px-3 py-1 text-xs ${cats.includes(c) ? "border-brand-500 bg-brand-50 font-semibold" : "border-line"}`}>{c}</button>)}</div>
      </div>
      <label className="text-sm">How many products roughly?<input value={f.catalogueSize} onChange={set("catalogueSize")} placeholder="e.g. 300" className={inp} /></label>
      <label className="text-sm">Documents (licence, register; PDF or photo, up to 3)<input type="file" multiple accept="application/pdf,image/*" onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 3))} className="mt-1 block w-full text-sm" /></label>
      <label className="text-sm md:col-span-2">Anything else<textarea value={f.message} onChange={set("message")} rows={3} className={inp} /></label>
      {err && <p className="text-sm text-sale md:col-span-2">{err}</p>}
      <button disabled={state === "busy"} className="tap rounded-lg bg-brand-500 py-3 font-semibold text-white disabled:opacity-60 md:col-span-2">{state === "busy" ? "Sending…" : "Send application"}</button>
    </form>
  );
}
