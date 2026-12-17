import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { currentSeller } from "@/lib/market-session";
import { adjustments, allOffers, getCfg, listSubs, payouts, sellerStats, subToken } from "@/lib/market";
import { getIndex } from "@/lib/catalog";
import { SellerCentral, type Tab } from "@/components/market/SellerCentral";

export const metadata: Metadata = { title: "Seller Central", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const TABS: Tab[] = ["dashboard", "orders", "inventory", "pricing", "payments", "performance", "settings", "setup"];

// Seller Central: dashboard, orders, inventory, pricing, payments, account health, settings and set-up.
export default async function SellerHome({ searchParams }: { searchParams: Promise<{ tab?: string; expired?: string }> }) {
  if (!MARKET) notFound();
  const sp = await searchParams;
  const s = await currentSeller();
  if (!s) redirect(sp.expired ? "/seller/login/?expired=1" : "/seller/login/");
  const tab: Tab = s.status === "draft" && !sp.tab ? "setup" : TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "dashboard";
  const [subs, offers, pays, cfg, idx, stats, adj] = await Promise.all([listSubs(s.id, 300), allOffers(), payouts(s.id), getCfg(), getIndex(), sellerStats(s.id), adjustments(s.id)]);
  const mine = [...offers].flatMap(([pid, list]) => {
    const o = list.find((x) => x.sellerId === s.id);
    const p = idx.byId.get(pid);
    if (!o || !p) return [];
    const best = Math.min(p.inStock ? p.price : Infinity, ...list.filter((x) => x.stock > 0).map((x) => x.price));
    return [{ productId: pid, slug: p.slug, name: p.name, brand: p.brand, size: p.variant ?? p.size, barcode: p.barcode ?? "", image: p.image ?? "", ourPrice: p.price, price: o.price, stock: o.stock, expiry: o.expiry ?? "", best: o.price <= best, sellers: list.length + 1, returnDays: o.returnDays, warrantyMonths: o.warrantyMonths }];
  }).sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
  return (
    <SellerCentral
      tab={tab}
      seller={{ id: s.id, name: s.name, slug: s.slug, kind: s.kind, area: s.area, city: s.city, about: s.about, pickup: s.pickup, phone: s.phone, email: s.email, prepHours: s.prepHours, terms: { returnDays: s.terms?.returnDays ?? 10, warrantyMonths: s.terms?.warrantyMonths ?? 0 }, status: s.status, demo: !!s.demo, profile: s.profile ?? {} }}
      cfg={{ holdDays: cfg.holdDays, orderFee: cfg.orderFee, rates: cfg.rates, defaultRate: cfg.defaultRate }}
      stats={stats}
      subs={subs.map((x) => ({ ...x, label: `/seller/label/${encodeURIComponent(x.id)}/?t=${subToken(x.id)}` }))}
      offers={mine}
      payouts={pays}
      adjustments={adj}
      categories={[...new Set(idx.all.map((p) => p.category).filter(Boolean))].sort()}
    />
  );
}
