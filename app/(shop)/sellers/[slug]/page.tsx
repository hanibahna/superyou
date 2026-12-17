import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { allOffers, sellerBySlug, SELF } from "@/lib/market";
import { getIndex } from "@/lib/catalog";
import { imgUrl } from "@/lib/img";
import { money } from "@/lib/format";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// A seller's shop page: who they are and everything they sell on SuperYou.
export default async function SellerShop({ params }: { params: Promise<{ slug: string }> }) {
  if (!MARKET) notFound();
  const { slug } = await params;
  const s = await sellerBySlug(slug);
  if (!s || s.id === SELF || s.status !== "active") notFound();
  const [offers, idx] = await Promise.all([allOffers(), getIndex()]);
  const items = [...offers].flatMap(([pid, list]) => {
    const o = list.find((x) => x.sellerId === s.id && x.stock > 0);
    const p = idx.byId.get(pid);
    return o && p && p.status === "active" ? [{ p, o }] : [];
  }).sort((a, b) => a.p.brand.localeCompare(b.p.brand));
  return (
    <div className="container-x py-6 md:py-10">
      <p className="text-sm text-muted">Seller on SuperYou</p>
      <h1 className="text-2xl font-semibold md:text-3xl">{s.name}</h1>
      <p className="mt-1 text-sm text-muted">{s.area}, {s.city}{s.ratings ? ` · ★ ${s.rating.toFixed(1)} (${s.ratings} ratings)` : ""} · on SuperYou since {new Date(s.joined).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
      {s.about && <p className="mt-3 max-w-2xl text-sm">{s.about}</p>}
      <p className="mt-2 text-xs text-muted">Paid to SuperYou and delivered by SuperYou with the rest of your order. Returns through SuperYou.</p>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {items.map(({ p, o }) => (
          <Link key={p.id} href={`/products/${p.slug}/${p.variant ? `?v=${p.id}` : ""}`} className="rounded-2xl border border-line p-3 hover:border-ink">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.image && <img src={imgUrl(p.image, 300)} alt="" className="aspect-square w-full object-contain" />}
            <p className="mt-2 text-xs font-semibold uppercase text-muted">{p.brand}</p>
            <p className="line-clamp-2 text-sm">{p.name}</p>
            <p className="mt-1 font-bold">{money(o.price)}</p>
          </Link>
        ))}
        {!items.length && <p className="col-span-full text-sm text-muted">No products listed right now.</p>}
      </div>
    </div>
  );
}
