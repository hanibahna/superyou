import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MARKET } from "@/lib/market-mode";
import { getCfg } from "@/lib/market";
import { policies, POLICY_VERSION } from "@/lib/market-policies";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const LINKS: [string, string][] = [["returns", "Returns & refunds"], ["guarantee", "SuperYou Guarantee"], ["marketplace-terms", "Conditions of sale"], ["seller-agreement", "Seller Agreement"]];

// Marketplace policies (marketplace copy): returns, guarantee, conditions of sale, seller agreement.
export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!MARKET) notFound();
  const { slug } = await params;
  const cfg = await getCfg();
  const p = policies({ holdDays: cfg.holdDays, returnFee: cfg.returnFee, orderFee: cfg.orderFee, rates: [...new Set(Object.values(cfg.rates))].sort((a, b) => a - b) }).find((x) => x.slug === slug);
  if (!p) notFound();
  return (
    <div className="container-x grid gap-8 py-8 md:grid-cols-[220px_1fr] md:py-12">
      <nav className="text-sm">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Policies</p>
        <ul className="space-y-1">{LINKS.map(([s, l]) => <li key={s}><Link href={`/policies/${s}/`} className={`block rounded px-2 py-1 ${s === slug ? "bg-[#232f3e] font-semibold text-white" : "hover:bg-[#f2f2f2]"}`}>{l}</Link></li>)}</ul>
      </nav>
      <article className="max-w-3xl">
        <p className="mb-4 rounded-lg border border-[#f5a524] bg-[#fffaf0] p-3 text-xs">Draft for the marketplace test copy, version {POLICY_VERSION}. To be reviewed by a lawyer before use.</p>
        <h1 className="text-3xl font-semibold">{p.title}</h1>
        <p className="mt-3 text-muted">{p.intro}</p>
        {p.sections.map((s) => (
          <section key={s.h} className="mt-6">
            <h2 className="text-lg font-semibold">{s.h}</h2>
            {s.p.map((t, i) => <p key={i} className="mt-2 text-[15px] leading-relaxed">{t}</p>)}
          </section>
        ))}
      </article>
    </div>
  );
}
