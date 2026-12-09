"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// One row of tabs across every Pricing page, so everything that sets a price (scenarios, margins, discounts,
// Black Friday, SuperPrice, SuperPrime, Subscribe & save, bulk buy, delivery fees) sits together.
const TABS = [
  { href: "/admin/pricing/scenarios/", label: "Scenarios" },
  { href: "/admin/pricing/", label: "Overview" },
  { href: "/admin/pricing/status/", label: "Discount status" },
  { href: "/admin/margins/", label: "Margins & costs" },
  { href: "/admin/promotions/", label: "Discounts & codes" },
  { href: "/admin/black-friday/", label: "Black Friday" },
  { href: "/admin/superprice/", label: "SuperPrice" },
  { href: "/admin/pricing/analysis/", label: "Price analysis" },
  { href: "/admin/pricing/superprime/", label: "SuperPrime" },
  { href: "/admin/pricing/subscribe/", label: "Subscribe & bulk" },
  { href: "/admin/pricing/delivery/", label: "Delivery fees" },
];

export function PricingTabs() {
  const path = usePathname();
  return (
    <div className="mb-5">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-muted">Pricing</p>
      <nav className="no-scrollbar flex gap-2 overflow-x-auto">
        {TABS.map((t) => {
          const best = TABS.map((x) => x.href).filter((h) => path.startsWith(h.replace(/\/$/, ""))).sort((a, b) => b.length - a.length)[0];
          const on = t.href === best;
          return <Link key={t.href} href={t.href} className={`shrink-0 rounded-full px-4 py-1.5 text-sm ${on ? "bg-ink text-white" : "bg-white hover:bg-white/70"}`}>{t.label}</Link>;
        })}
      </nav>
    </div>
  );
}
