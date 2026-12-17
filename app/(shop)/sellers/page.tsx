import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { allOffers, sellers, SELF_SELLER } from "@/lib/market";

export const metadata: Metadata = { title: "Sellers", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// All the pharmacies, beauty stores and brands that sell on SuperYou.
export default async function SellersPage() {
  if (!MARKET) notFound();
  const [map, offers] = await Promise.all([sellers(), allOffers()]);
  const count = new Map<string, number>();
  for (const list of offers.values()) for (const o of list) if (o.stock > 0) count.set(o.sellerId, (count.get(o.sellerId) ?? 0) + 1);
  const list = [...map.values()].filter((s) => s.status === "active").sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0));
  return (
    <div className="container-x py-6 md:py-10">
      <h1 className="text-2xl font-semibold md:text-3xl">Sellers on SuperYou</h1>
      <p className="mt-1 text-sm text-muted">Every order is paid to SuperYou, checked and delivered by SuperYou, whoever the seller.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Link href="/shop/?seller=superyou" className="rounded-2xl border border-line p-5 hover:border-ink">
          <p className="font-semibold">{SELF_SELLER.name}</p>
          <p className="text-sm text-muted">Zalka · sold and shipped by SuperYou</p>
        </Link>
        {list.map((s) => (
          <Link key={s.id} href={`/sellers/${s.slug}/`} className="rounded-2xl border border-line p-5 hover:border-ink">
            <p className="font-semibold">{s.name}</p>
            <p className="text-sm text-muted">{s.area}{s.city && s.city !== s.area ? `, ${s.city}` : ""}{s.ratings ? ` · ★ ${s.rating.toFixed(1)} (${s.ratings})` : ""}</p>
            <p className="mt-2 text-xs">{(count.get(s.id) ?? 0).toLocaleString("en")} products</p>
          </Link>
        ))}
      </div>
      <div className="mt-8 rounded-2xl bg-[#232f3e] p-6 text-white">
        <p className="text-lg font-bold">Have a pharmacy, beauty store or brand?</p>
        <p className="text-sm text-white/80">Reach customers across Lebanon. We collect the payment, pick up and deliver.</p>
        <Link href="/sell/" className="mt-3 inline-block rounded-lg bg-[#f5a524] px-5 py-2.5 font-bold text-ink">Start selling</Link>
      </div>
    </div>
  );
}
