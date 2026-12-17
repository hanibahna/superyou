import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { currentSeller } from "@/lib/market-session";
import { allOffers, balances, getCfg, listSubs, payouts, subToken } from "@/lib/market";
import { getIndex } from "@/lib/catalog";
import { SellerPortal } from "@/components/market/SellerPortal";

export const metadata: Metadata = { title: "Seller portal", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Seller portal: orders to prepare, products and prices, statement.
export default async function SellerHome({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (!MARKET) notFound();
  const s = await currentSeller();
  if (!s) {
    const { expired } = await searchParams;
    return (
      <div className="container-x max-w-xl py-16 text-center">
        <h1 className="text-2xl font-semibold">Seller portal</h1>
        <p className="mt-3 text-muted">{expired ? "That sign-in link has expired. Ask the SuperYou team for a new one." : "Open the sign-in link the SuperYou team sent you to manage your products and orders."}</p>
        <Link href="/sell/" className="mt-6 inline-block rounded-lg bg-brand-500 px-5 py-3 font-semibold text-white">Not a seller yet? Apply</Link>
      </div>
    );
  }
  const [subs, offers, bal, pays, cfg, idx] = await Promise.all([listSubs(s.id, 300), allOffers(), balances(), payouts(s.id), getCfg(), getIndex()]);
  const mine = [...offers].flatMap(([pid, list]) => {
    const o = list.find((x) => x.sellerId === s.id);
    const p = idx.byId.get(pid);
    if (!o || !p) return [];
    const best = Math.min(p.inStock ? p.price : Infinity, ...list.filter((x) => x.stock > 0).map((x) => x.price));
    return [{ productId: pid, slug: p.slug, name: p.name, brand: p.brand, size: p.variant ?? p.size, barcode: p.barcode ?? "", image: p.image ?? "", ourPrice: p.price, price: o.price, stock: o.stock, expiry: o.expiry ?? "", best: o.price <= best, sellers: list.length + 1 }];
  }).sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
  return (
    <SellerPortal
      seller={{ id: s.id, name: s.name, slug: s.slug, area: s.area, demo: !!s.demo }}
      cfg={{ holdDays: cfg.holdDays, orderFee: cfg.orderFee }}
      subs={subs.map((x) => ({ ...x, label: `/seller/label/${encodeURIComponent(x.id)}/?t=${subToken(x.id)}` }))}
      offers={mine}
      balance={bal.get(s.id) ?? { due: 0, pending: 0, dueIds: [], paid: 0 }}
      payouts={pays}
    />
  );
}
