"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { areaOf, can, roleInfo, type Role } from "@/lib/roles";
import { MARKET } from "@/lib/market-mode";

const groups: { title: string; links: { href: string; label: string }[] }[] = [
  ...(MARKET ? [{ title: "Marketplace", links: [{ href: "/admin/market/", label: "Sellers, pick-ups & payouts" }] }] : []),
  { title: "", links: [{ href: "/admin/", label: "Dashboard" }, { href: "/admin/orders/", label: "Orders" }, { href: "/admin/sales/", label: "Sales" }, { href: "/admin/visitors/", label: "Visitors (live)" }, { href: "/admin/bookings/", label: "Bookings & sign-ups" }, { href: "/admin/subscriptions/", label: "Subscriptions" }, { href: "/admin/lifespans/", label: "How long products last" }, { href: "/admin/influencers/", label: "Referrals & influencers" }, { href: "/admin/calls/", label: "Calls & appointments" }, { href: "/admin/sections/", label: "Sections & AI" }] },
  {
    title: "Orders & stock",
    links: [
      { href: "/admin/inventory/", label: "Inventory" },
      { href: "/admin/orders/pickup/", label: "Pickup sheet" },
      { href: "/admin/payables/", label: "Payables & courier cash" },
      { href: "/admin/accounting/", label: "Accounting & what-if" },
      { href: "/admin/wholesale/", label: "Wholesale enquiries" },
      { href: "/admin/bulk-buyers/", label: "Bulk buyers" },
      { href: "/admin/carts/", label: "Abandoned carts" },
      { href: "/admin/giftcards/", label: "Gift cards" },
    ],
  },
  {
    title: "Catalog",
    links: [
      { href: "/admin/products/", label: "Products" },
      { href: "/admin/products/neovitale/", label: "NeoVitale removals" },
      { href: "/admin/products/descriptions/", label: "Descriptions" },
      { href: "/admin/taxonomy/", label: "Categories & concerns" },
      { href: "/admin/collections/", label: "Collections" },
      { href: "/admin/visibility/", label: "Catalog visibility" },
      { href: "/admin/labels/", label: "Product labels" },
      { href: "/admin/meta-catalog/", label: "Meta catalog exclusions" },
      { href: "/admin/sourcing/", label: "Sourcing: local & imported" },
      { href: "/admin/import/", label: "Import / export" },
    ],
  },
  {
    title: "Pricing",
    links: [
      { href: "/admin/pricing/scenarios/", label: "Pricing scenarios" },
      { href: "/admin/pricing/simulator/", label: "Purchase simulator" },
      { href: "/admin/pricing/", label: "Pricing overview" },
      { href: "/admin/pricing/status/", label: "Discount status" },
      { href: "/admin/margins/", label: "Margins & costs" },
      { href: "/admin/promotions/", label: "Discounts & codes" },
      { href: "/admin/black-friday/", label: "Black Friday" },
      { href: "/admin/superprice/", label: "SuperPrice" },
      { href: "/admin/pricing/analysis/", label: "Price analysis vs shops" },
      { href: "/admin/pricing/superprime/", label: "SuperPrime" },
      { href: "/admin/pricing/subscribe/", label: "Subscribe & bulk buy" },
      { href: "/admin/pricing/delivery/", label: "Delivery fees" },
    ],
  },
  {
    title: "Marketing",
    links: [
      { href: "/admin/marketing/", label: "Campaigns & ads" }, { href: "/admin/marketing/ads/", label: "Ad maker" }, { href: "/admin/marketing/studio/", label: "Post studio" },
      { href: "/admin/growth/", label: "Growth & loyalty" },
      { href: "/admin/reviews/", label: "Reviews" },
      { href: "/admin/club/", label: "Club members & codes" },
      { href: "/admin/whatsapp/", label: "WhatsApp" },
      { href: "/admin/sms/", label: "SMS" },
      { href: "/admin/app/", label: "Mobile app & push" },
      { href: "/admin/videos/", label: "Video library" },
      { href: "/admin/routine/", label: "Routine finder" },
      { href: "/admin/services/", label: "Services & events" },
      { href: "/admin/subscribers/", label: "Subscribers" },
    ],
  },
  {
    title: "Online store",
    links: [
      { href: "/admin/homepage/", label: "Homepage" },
      { href: "/admin/main-panel/", label: "Main panel (top of home)" },
      { href: "/admin/navigation/", label: "Navigation" },
      { href: "/admin/appearance/", label: "Themes & colours" },
      { href: "/admin/christmas/", label: "🎄 Christmas mode" },
      { href: "/admin/search/", label: "Search & filters" },
      { href: "/admin/translations/", label: "Languages & translations" },
      { href: "/admin/settings/", label: "Settings" },
      { href: "/admin/operations/", label: "Operations" },
    ],
  },
  {
    title: "Team",
    links: [
      { href: "/admin/staff/", label: "Staff accounts" },
      { href: "/admin/security/", label: "My sign-in security" },
      { href: "/admin/activity/", label: "Activity log" },
      { href: "/admin/team-app/", label: "Test the app" },
      { href: "/admin/team-app/preview/", label: "iPhone preview" },
      { href: "/admin/manual/", label: "Manual" },
      { href: "/admin/help/", label: "Help & guides" },
    ],
  },
];

export function AdminNav({ role, name }: { role: Role; name: string }) {
  const path = usePathname();
  // Black Friday test mode: a blinking marker so it isn't forgotten (turn it off in Pricing → Black Friday).
  const [bfTest, setBfTest] = useState(false);
  useEffect(() => { fetch("/api/admin/black-friday/?test=1").then((r) => (r.ok ? r.json() : null)).then((j) => setBfTest(!!j?.on)).catch(() => {}); }, [path]);
  const all = groups.flatMap((g) => g.links.map((l) => l.href));
  // The most specific link wins (Orders vs Pickup sheet).
  const best = all.filter((h) => (h === "/admin/" ? path === "/admin" || path === "/admin/" : path.startsWith(h.replace(/\/$/, "")))).sort((a, b) => b.length - a.length)[0];
  const active = (href: string) => href === best;
  const visible = groups.map((g) => ({ ...g, links: g.links.filter((l) => can(role, areaOf(l.href))) })).filter((g) => g.links.length);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  useEffect(() => { setOpen(false); setQ(""); }, [path]);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [open]);
  const here = visible.find((g) => g.links.some((l) => active(l.href)));
  const hereLink = here?.links.find((l) => active(l.href));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = words.length ? visible.flatMap((g) => g.links.filter((l) => words.every((w) => `${l.label} ${g.title}`.toLowerCase().includes(w))).map((l) => ({ ...l, group: g.title }))) : [];
  const signOut = async () => { await fetch("/api/admin/logout/", { method: "POST" }); window.location.href = "/admin/login/"; };
  return (
    <>
    {/* Phones and tablets: a slim top bar; the full menu opens as a sheet, by section, with a search. */}
    <div className="sticky top-0 z-40 bg-ink text-white lg:hidden print:hidden">
      {bfTest && <Link href="/admin/black-friday/" className="block bg-red-600 px-4 py-1.5 text-center text-xs font-bold text-white">● Black Friday TEST MODE is on · turn off</Link>}
      <div className="flex items-center gap-3 px-4 py-3">
        <Link href="/admin/" aria-label="Admin home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/superyou-logo-white.svg" alt="SuperYou" className="h-3.5 w-auto" />
        </Link>
        <span className="min-w-0 flex-1 truncate text-sm text-white/70">{hereLink ? `${here?.title ? `${here.title} › ` : ""}${hereLink.label}` : ""}</span>
        <button onClick={() => { setOpenGroup(here?.title ?? ""); setOpen(true); }} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold" aria-label="Open admin menu">
          <span aria-hidden>☰</span> Menu
        </button>
      </div>
    </div>
    {open && (
      <div className="fixed inset-0 z-[80] flex flex-col bg-ink text-white lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
        <div className="flex items-center gap-3 px-4 pb-2 pt-[calc(12px+env(safe-area-inset-top))]">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the admin (e.g. prices, coupons, posts)" className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2.5 text-sm text-white placeholder:text-white/40 outline-none" />
          <button onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-lg" aria-label="Close menu">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(24px+env(safe-area-inset-bottom))]">
          {words.length ? (
            <div className="pt-2">
              {matches.map((l) => (
                <Link key={l.href} href={l.href} className="flex items-baseline justify-between gap-3 rounded-lg px-3 py-3 hover:bg-white/5">
                  <span className="font-medium">{l.label}</span><span className="text-xs text-white/40">{l.group || "Main"}</span>
                </Link>
              ))}
              {!matches.length && <p className="px-3 py-6 text-sm text-white/50">Nothing matches “{q}”.</p>}
            </div>
          ) : (
            visible.map((g) => {
              const key = g.title || "Main";
              const isOpen = openGroup === g.title;
              return (
                <div key={key} className="border-b border-white/10">
                  <button onClick={() => setOpenGroup(isOpen ? null : g.title)} className="flex w-full items-center justify-between px-3 py-3.5 text-left">
                    <span className="text-sm font-bold uppercase tracking-wider text-white/80">{key}</span>
                    <span className="text-xs text-white/40">{g.links.length} {isOpen ? "▴" : "▾"}</span>
                  </button>
                  {isOpen && (
                    <div className="grid grid-cols-2 gap-1 pb-3">
                      {g.links.map((l) => (
                        <Link key={l.href} href={l.href} className={`rounded-lg px-3 py-2.5 text-sm ${active(l.href) ? "bg-white/15 font-semibold text-white" : "bg-white/5 text-white/80"}`}>{l.label}</Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div className="mt-4 flex gap-2 px-3">
            <a href="/" target="_blank" className="flex-1 rounded-lg bg-white/5 px-3 py-2.5 text-center text-sm">View shop ↗</a>
            <button onClick={signOut} className="flex-1 rounded-lg bg-white/5 px-3 py-2.5 text-sm">Sign out</button>
          </div>
          <p className="mt-3 px-3 text-xs text-white/40">{name} · {roleInfo[role].label}</p>
        </div>
      </div>
    )}
    <aside className="hidden bg-ink text-white/80 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto print:hidden">
      <style>{"@keyframes bfblink{0%,100%{opacity:1}50%{opacity:.3}}"}</style>
      {bfTest && <Link href="/admin/black-friday/" className="block bg-red-600 px-4 py-2 text-center text-xs font-bold text-white" style={{ animation: "bfblink 1s ease-in-out infinite" }}>● Black Friday TEST MODE is on · turn off</Link>}
      <div className="px-5 py-5">
        <Link href="/admin/" className="text-xl font-extrabold text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/superyou-logo-white.svg" alt="SuperYou" className="inline h-4 w-auto" />{" "}
          <span className="text-xs font-medium text-white/50">admin</span>
        </Link>
        <p className="pt-2 text-xs text-white/50">{name} · {roleInfo[role].label}</p>
      </div>
      <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-3 text-sm lg:flex-col lg:pb-0">
        {visible.map((g) => (
          <div key={g.title} className="contents lg:block">
            {g.title && <p className="hidden px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-widest text-white/40 lg:block">{g.title}</p>}
            {g.links.map((l) => (
              <Link key={l.href} href={l.href} className={`block shrink-0 rounded-lg px-3 py-2 ${active(l.href) ? "bg-white/10 font-semibold text-white" : "hover:bg-white/5 hover:text-white"}`}>
                {l.label}
                {bfTest && l.href === "/admin/black-friday/" && <span className="ms-2 rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white" style={{ animation: "bfblink 1s ease-in-out infinite" }}>TEST</span>}
              </Link>
            ))}
          </div>
        ))}
        <a href="/" target="_blank" className="shrink-0 rounded-lg px-3 py-2 hover:bg-white/5 hover:text-white">View shop ↗</a>
        <button
          onClick={async () => {
            await fetch("/api/admin/logout/", { method: "POST" });
            window.location.href = "/admin/login/";
          }}
          className="shrink-0 rounded-lg px-3 py-2 text-left hover:bg-white/5 hover:text-white lg:mt-4"
        >
          Sign out
        </button>
      </nav>
    </aside>
    </>
  );
}
