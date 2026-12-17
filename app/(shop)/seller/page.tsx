import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { currentSeller } from "@/lib/market-session";
import { adjustments, allOffers, getAccount, getCfg, listSubs, payouts, sellerStats, subToken } from "@/lib/market";
import { questionsFor, requests, thread, unread, markRead } from "@/lib/market-extra";
import { listReturns } from "@/lib/market-returns";
import { getIndex } from "@/lib/catalog";
import { SellerCentral, type Tab } from "@/components/market/SellerCentral";

export const metadata: Metadata = { title: "Seller Central", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const TABS: Tab[] = ["dashboard", "orders", "inventory", "pricing", "payments", "performance", "questions", "messages", "settings", "setup"];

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
    return [{ productId: pid, slug: p.slug, name: p.name, brand: p.brand, size: p.variant ?? p.size, barcode: p.barcode ?? "", image: p.image ?? "", ourPrice: p.price, price: o.price, stock: o.stock, expiry: o.expiry ?? "", best: o.price <= best, sellers: list.length + 1, returnDays: o.returnDays, warrantyMonths: o.warrantyMonths, wasPrice: o.wasPrice, dealUntil: o.dealUntil }];
  }).sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
  // Questions on the products this seller lists, the thread with SuperYou, product requests, and what needs them now.
  const myPids = mine.map((o) => o.productId);
  const [qs, th, reqs, acct, rets] = await Promise.all([questionsFor(myPids), thread(s.id), requests(), getAccount(s.email), listReturns().catch(() => [])]);
  if (tab === "messages" && unread(th, "seller")) await markRead(s.id, "seller");
  const questions = qs.map((q) => { const p = idx.byId.get(q.productId); return { id: q.id, productId: q.productId, product: p ? `${p.brand} ${p.name}` : q.productId, slug: p?.slug ?? "", q: q.q, at: q.at, mine: q.answers.find((a) => a.by === s.id)?.a, others: q.answers.filter((a) => a.by !== s.id).map(({ byName, a }) => ({ byName, a })) }; });
  const openQs = questions.filter((q) => !q.mine).length;
  const newMsgs = tab === "messages" ? 0 : unread(th, "seller");
  const myReturns = rets.filter((r) => r.status === "requested" && r.items.some((l) => l.sellerId === s.id)).length;
  const notes = [
    ...(stats.open ? [{ tone: "warn" as const, text: `${stats.open} order${stats.open === 1 ? "" : "s"} to pack and mark ready`, href: "/seller/?tab=orders" }] : []),
    ...(stats.health.late ? [{ tone: "warn" as const, text: `${stats.health.late} order${stats.health.late === 1 ? " is" : "s are"} late`, href: "/seller/?tab=orders" }] : []),
    ...(myReturns ? [{ tone: "warn" as const, text: `${myReturns} return request${myReturns === 1 ? "" : "s"} on your items`, href: "/seller/?tab=payments" }] : []),
    ...(openQs ? [{ tone: "info" as const, text: `${openQs} customer question${openQs === 1 ? "" : "s"} to answer`, href: "/seller/?tab=questions" }] : []),
    ...(newMsgs ? [{ tone: "info" as const, text: `${newMsgs} new message${newMsgs === 1 ? "" : "s"} from SuperYou`, href: "/seller/?tab=messages" }] : []),
    ...(stats.listings.soldOut ? [{ tone: "info" as const, text: `${stats.listings.soldOut} product${stats.listings.soldOut === 1 ? " is" : "s are"} sold out`, href: "/seller/?tab=inventory" }] : []),
    ...(stats.notBest.length ? [{ tone: "info" as const, text: `Another seller is cheaper on ${stats.notBest.length} product${stats.notBest.length === 1 ? "" : "s"}`, href: "/seller/?tab=pricing" }] : []),
  ];
  return (
    <SellerCentral
      extras={{ questions, msgs: th.msgs, notes, openQs, newMsgs, hasAccount: !!acct && acct.sellerId === s.id, requests: reqs.filter((r) => r.sellerId === s.id).map((r) => ({ id: r.id, at: r.at, status: r.status, brand: r.brand, name: r.name, size: r.size, reply: r.reply, slug: r.productId ? idx.byId.get(r.productId)?.slug : undefined })) }}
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
