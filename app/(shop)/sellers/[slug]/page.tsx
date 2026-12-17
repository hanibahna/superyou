import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { allOffers, liveDeal, sellerBySlug, SELF } from "@/lib/market";
import { getIndex, getTaxonomy } from "@/lib/catalog";
import { imgUrl } from "@/lib/img";
import { money } from "@/lib/format";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const Stars = ({ n }: { n: number }) => <span className="text-[#c45500]">{"★".repeat(Math.round(n))}{"☆".repeat(5 - Math.round(n))}</span>;

// A seller's storefront: who they are, ratings, and everything they sell, with search and category filter.
export default async function SellerShop({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; c?: string; sort?: string }> }) {
  if (!MARKET) notFound();
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const s = await sellerBySlug(slug);
  if (!s || s.id === SELF || s.status !== "active") notFound();
  const [offers, idx, tax, ratings] = await Promise.all([allOffers(), getIndex(), getTaxonomy(), (await import("@/lib/market-extra")).ratingsOf(s.id, 6)]);
  const all = [...offers].flatMap(([pid, list]) => {
    const o = list.find((x) => x.sellerId === s.id && x.stock > 0);
    const p = idx.byId.get(pid);
    return o && p && p.status === "active" ? [{ p, o, deal: liveDeal(o) }] : [];
  });
  const cats = [...all.reduce((m, x) => m.set(x.p.category, (m.get(x.p.category) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const catName = (k: string) => tax.categories.find((c) => c.slug === k)?.name ?? k;
  const q = (sp.q ?? "").trim().toLowerCase();
  const items = all
    .filter((x) => (!sp.c || x.p.category === sp.c) && (!q || `${x.p.brand} ${x.p.name} ${x.p.barcode ?? ""}`.toLowerCase().includes(q)))
    .sort((a, b) => sp.sort === "price" ? a.o.price - b.o.price : sp.sort === "deals" ? Number(b.deal) - Number(a.deal) : a.p.brand.localeCompare(b.p.brand) || a.p.name.localeCompare(b.p.name));
  const link = (k: Record<string, string | undefined>) => { const u = new URLSearchParams(Object.entries({ q: sp.q, c: sp.c, sort: sp.sort, ...k }).filter(([, v]) => v) as [string, string][]); return `/sellers/${s.slug}/${u.size ? `?${u}` : ""}`; };
  return (
    <div className="bg-[#eef0f2] pb-10">
      <section className="bg-white">
        <div className="container-x flex flex-wrap items-center gap-4 py-6">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-brand-50 text-2xl font-bold text-brand-700">{s.name.replace(/^Demo /, "").slice(0, 1)}</div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">Seller on SuperYou{s.kind === "pharmacy" ? " · pharmacy" : s.kind === "brand" ? " · brand store" : ""}</p>
            <h1 className="text-2xl font-semibold md:text-3xl">{s.name}</h1>
            <p className="mt-0.5 text-sm text-muted">{s.ratings ? <><Stars n={s.rating} /> {s.rating.toFixed(1)} ({s.ratings} rating{s.ratings === 1 ? "" : "s"}) · </> : "New seller · "}{s.area}{s.city && s.city !== s.area ? `, ${s.city}` : ""} · since {new Date(s.joined).toLocaleDateString("en-GB", { month: "long", year: "numeric" })} · {all.length} products</p>
          </div>
        </div>
        <div className="container-x pb-5">
          {s.about && <p className="max-w-3xl text-sm">{s.about}</p>}
          <p className="mt-1 text-xs text-muted">Paid to SuperYou and delivered by SuperYou with the rest of your order. {s.terms?.returnDays && s.terms.returnDays > 10 ? `${s.terms.returnDays}-day returns on this seller's items.` : "Returns through SuperYou."} <Link href="/policies/marketplace-terms/" className="underline">How buying from sellers works</Link></p>
        </div>
      </section>

      <div className="container-x mt-4 grid gap-4 lg:grid-cols-[220px_1fr]">
        <aside className="space-y-4">
          <form action={`/sellers/${s.slug}/`} className="flex gap-2">
            <input name="q" defaultValue={sp.q ?? ""} placeholder={`Search ${s.name}`} className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 text-sm" />
            {sp.c && <input type="hidden" name="c" value={sp.c} />}
            <button className="rounded-lg bg-ink px-3 text-sm font-semibold text-white">Go</button>
          </form>
          <nav className="rounded-2xl bg-white p-3 text-sm shadow-sm">
            <p className="mb-1 font-semibold">Departments</p>
            <Link href={link({ c: undefined })} className={`block rounded px-2 py-1 ${!sp.c ? "bg-brand-50 font-semibold" : "hover:bg-[#f6f6f6]"}`}>All ({all.length})</Link>
            {cats.map(([k, n]) => <Link key={k} href={link({ c: k })} className={`block rounded px-2 py-1 ${sp.c === k ? "bg-brand-50 font-semibold" : "hover:bg-[#f6f6f6]"}`}>{catName(k)} ({n})</Link>)}
          </nav>
          {ratings.length > 0 && (
            <div className="rounded-2xl bg-white p-3 text-sm shadow-sm">
              <p className="font-semibold">Recent ratings</p>
              <ul className="mt-1 space-y-2">{ratings.map((r) => <li key={r.orderId}><Stars n={r.stars} /> <span className="text-xs text-muted">{new Date(r.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>{r.comment && <p className="text-xs">{r.comment}</p>}</li>)}</ul>
            </div>
          )}
        </aside>
        <section>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <p className="text-muted">{items.length} product{items.length === 1 ? "" : "s"}{q ? ` for “${sp.q}”` : ""}{sp.c ? ` in ${catName(sp.c)}` : ""}</p>
            <span className="ms-auto">Sort:</span>
            {[["", "Brand"], ["price", "Price"], ["deals", "Deals first"]].map(([k, l]) => <Link key={k} href={link({ sort: k || undefined })} className={`rounded-full border px-2.5 py-0.5 ${(sp.sort ?? "") === k ? "border-ink font-semibold" : "border-line"}`}>{l}</Link>)}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
            {items.map(({ p, o, deal }) => (
              <Link key={p.id} href={`/products/${p.slug}/?seller=${encodeURIComponent(s.slug)}${p.variant ? `&v=${p.id}` : ""}`} className="rounded-2xl bg-white p-3 shadow-sm hover:ring-1 hover:ring-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image && <img src={imgUrl(p.image, 300)} alt="" loading="lazy" className="aspect-square w-full object-contain" />}
                <p className="mt-2 text-xs font-semibold uppercase text-muted">{p.brand}</p>
                <p className="line-clamp-2 text-sm">{p.name}</p>
                <p className="mt-1"><b>{money(o.price)}</b>{deal && <span className="ms-1 text-xs text-muted line-through">{money(o.wasPrice!)}</span>}</p>
                {deal && <p className="text-[11px] font-semibold text-[#cc0c39]">Deal until {new Date(o.dealUntil + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</p>}
              </Link>
            ))}
            {!items.length && <p className="col-span-full rounded-2xl bg-white p-6 text-sm text-muted">Nothing matches. <Link href={`/sellers/${s.slug}/`} className="underline">See everything from {s.name}</Link></p>}
          </div>
        </section>
      </div>
    </div>
  );
}
