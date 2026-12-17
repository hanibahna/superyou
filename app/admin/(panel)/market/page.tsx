import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { MARKET } from "@/lib/market-mode";
import { allOffers, applications, balances, getCfg, listSubs, payouts, sellers } from "@/lib/market";
import { getIndex } from "@/lib/catalog";
import { MarketAdmin } from "@/components/admin/MarketAdmin";

export const dynamic = "force-dynamic";

// Admin → Marketplace (marketplace copy only).
export default async function MarketPage() {
  if (!MARKET) notFound();
  await requireAdmin("settings");
  const { listReturns } = await import("@/lib/market-returns");
  const [cfg, map, apps, subs, bal, offers, pays, idx, rets] = await Promise.all([getCfg(), sellers(), applications(), listSubs(undefined, 300), balances(), allOffers(), payouts(), getIndex(), listReturns(200)]);
  const offerCount = new Map<string, number>();
  for (const list of offers.values()) for (const o of list) offerCount.set(o.sellerId, (offerCount.get(o.sellerId) ?? 0) + 1);
  const live = subs.filter((s) => !s.test);
  const x = await import("@/lib/market-extra");
  const [openQs, threads, reqs] = await Promise.all([x.openQuestions(), x.allThreads(), x.requests()]);
  const stats = {
    sellers: [...map.values()].filter((s) => s.status === "active").length,
    products: offers.size,
    offers: [...offerCount.values()].reduce((a, b) => a + b, 0),
    open: live.filter((s) => s.status === "new" || s.status === "ready").length,
    gmv: +live.filter((s) => !["cancelled", "returned"].includes(s.status)).reduce((a, s) => a + s.gross, 0).toFixed(2),
    take: +live.filter((s) => s.status === "delivered").reduce((a, s) => a + s.commission + s.fee, 0).toFixed(2),
  };
  return (
    <MarketAdmin
      cfg={cfg}
      categories={[...new Set(idx.all.map((p) => p.category).filter(Boolean))].sort()}
      stats={stats}
      sellers={[...map.values()].map((s) => ({ ...s, offers: offerCount.get(s.id) ?? 0, bal: bal.get(s.id) ?? { due: 0, pending: 0, dueIds: [], paid: 0 } }))}
      apps={apps}
      subs={subs}
      payouts={pays}
      returns={rets}
      questions={openQs.map((q) => { const p = idx.byId.get(q.productId); return { id: q.id, productId: q.productId, product: p ? `${p.brand} ${p.name}` : q.productId, slug: p?.slug ?? "", q: q.q, at: q.at }; })}
      threads={threads.map((t) => ({ sellerId: t.seller.id, seller: t.seller.name, msgs: t.thread.msgs, unread: x.unread(t.thread, "superyou") }))}
      requests={reqs}
    />
  );
}
