"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Taxonomy } from "@/lib/data/catalog";
import type { MenuItem } from "@/lib/site";
import { useSite, useT } from "@/lib/site-context";
import { useShop } from "@/lib/store";
import { BagIcon, CloseIcon, HeartIcon, MenuIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/Growth";
import { SearchBox } from "@/components/SearchBox";

export type MarketSellerLink = { slug: string; name: string; area: string };

// Marketplace copy: a marketplace header.
// Row 1: logo · deliver to · search with a department picker · account · wishlist · bag.
// Row 2: "☰ All" (the master menu) and quick links (Today's deals, Best sellers, New arrivals, Sellers…).
// The master menu slides in from the left, grouped in blocks; a department opens its own panel.
export function MarketHeader({ taxonomy, sellers }: { taxonomy: Taxonomy; sellers: MarketSellerLink[] }) {
  const tx = useT();
  const { settings, growth, routineEnabled } = useSite();
  const { count, wishlist, setDrawerOpen } = useShop();
  const [open, setOpen] = useState(false);
  const hdr = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = hdr.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--hdr-h", `${Math.round(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const departments = taxonomy.categories.filter((c) => c.menu !== false).map((c) => ({ slug: c.slug, name: c.name }));
  const store = settings.store;
  const quick: [string, string][] = [
    ["Today's deals", "/shop/?sale=1&sort=discount"],
    ["Best sellers", "/shop/"],
    ["New arrivals", "/shop/?sort=new"],
    ["Sellers", "/sellers/"],
    ["Customer service", store.whatsapp ? `https://wa.me/${store.whatsapp}` : "/faq/"],
  ];
  // Phones: the quick-links row folds away once the shopper scrolls down, so content gets the screen.
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    const on = () => setFolded((v) => (v ? scrollY > 40 : scrollY > 120));
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);

  return (
    <header ref={hdr} className="site-header sticky top-0 z-40 text-white">
      <div className="bg-[#131921]">
        <div className="container-x flex h-14 items-center gap-2 md:h-[60px] md:gap-4">
          <button className="-ms-2 grid h-11 w-11 place-items-center lg:hidden" onClick={() => setOpen(true)} aria-label={tx("Open menu")}><MenuIcon /></button>
          <Link href="/" aria-label={`${store.name} home`} className="flex shrink-0 items-center gap-2 rounded px-1 py-1 outline-none ring-white/70 hover:ring-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/superyou-mark.svg" alt="" aria-hidden className="h-7 w-7 rounded-md md:h-8 md:w-8" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/superyou-logo-white.svg" alt={store.name} className="h-4 w-auto md:h-5" />
          </Link>
          <Link href="/pages/delivery/" className="hidden shrink-0 rounded px-1 py-1 leading-tight ring-white/70 hover:ring-1 md:block">
            <span className="block text-[11px] text-white/70">{tx("Deliver to")}</span>
            <span className="block text-sm font-bold">📍 {tx("Lebanon")}</span>
          </Link>
          <SearchBox departments={departments} sellers={sellers} className="mx-2 hidden min-w-0 max-w-4xl flex-1 text-ink lg:block" />
          <nav className="ms-auto flex items-center gap-0.5 lg:ms-0">
            <LangSwitch className="hidden px-2 text-sm font-semibold xl:block" />
            <Link href="/account/" className="hidden rounded px-2 py-1 leading-tight ring-white/70 hover:ring-1 sm:block">
              <span className="block text-[11px] text-white/70">{tx("Hello, sign in")}</span>
              <span className="block text-sm font-bold">{tx("Account")}</span>
            </Link>
            <Link href="/account/" className="hidden rounded px-2 py-1 leading-tight ring-white/70 hover:ring-1 lg:block">
              <span className="block text-[11px] text-white/70">{tx("Returns")}</span>
              <span className="block text-sm font-bold">{tx("& Orders")}</span>
            </Link>
            <Link href="/wishlist/" aria-label={tx("Wishlist")} className="relative grid h-11 w-11 place-items-center rounded ring-white/70 hover:ring-1">
              <HeartIcon />
              {wishlist.length > 0 && <Badge n={wishlist.length} />}
            </Link>
            <button onClick={() => setDrawerOpen(true)} aria-label={tx("Bag")} className="hdr-bag relative flex h-11 items-center gap-1 rounded px-2 ring-white/70 hover:ring-1">
              <BagIcon data-bag />
              <span className="hidden text-sm font-bold md:inline">{tx("Bag")}</span>
              {count > 0 && <Badge n={count} />}
            </button>
          </nav>
        </div>
        <div className="container-x pb-2 lg:hidden"><SearchBox departments={departments} sellers={sellers} className="text-ink" /></div>
      </div>
      <div className={`bg-[#232f3e] ${folded ? "max-lg:hidden" : ""}`}>
        <div className="container-x no-scrollbar flex h-10 items-center gap-1 overflow-x-auto whitespace-nowrap text-[13.5px]">
          <button onClick={() => setOpen(true)} className="-ms-1 flex h-8 shrink-0 items-center gap-1.5 rounded px-2 font-bold ring-white/70 hover:ring-1"><MenuIcon width={18} height={18} /> {tx("All")}</button>
          {quick.map(([l, h]) => (
            <Link key={l} href={h} target={h.startsWith("http") ? "_blank" : undefined} className="flex h-8 shrink-0 items-center rounded px-2 ring-white/70 hover:ring-1">{tx(l)}</Link>
          ))}
          <Link href="/account/" className="flex h-8 shrink-0 items-center rounded px-2 ring-white/70 hover:ring-1 lg:hidden">{tx("Returns & orders")}</Link>
          <Link href="/sell/" className="ms-auto flex h-8 shrink-0 items-center rounded px-2 font-bold text-[#febd69] ring-white/70 hover:ring-1">{tx("Sell on SuperYou")}</Link>
        </div>
      </div>
      {open && createPortal(<MasterMenu onClose={() => setOpen(false)} menu={settings.menu} departments={departments} sellers={sellers} extras={{ scan: !!growth.skinScan?.enabled, routine: !!routineEnabled, fitness: settings.menu.some((m) => /sports-nutrition|fitness/i.test(m.href)), whatsapp: store.whatsapp }} />, document.body)}
    </header>
  );
}

function Badge({ n }: { n: number }) {
  return <span className="absolute end-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#f5a524] px-1 text-[11px] font-bold text-ink">{n}</span>;
}

type Panel = { title: string; all?: { label: string; href: string }; items: { label: string; href: string; children?: MenuItem[] }[] };

/** The master menu ("☰ All"): blocks with headings; a department with sub-sections opens its own panel. */
function MasterMenu({ onClose, menu, departments, sellers, extras }: { onClose: () => void; menu: MenuItem[]; departments: { slug: string; name: string }[]; sellers: MarketSellerLink[]; extras: { scan: boolean; routine: boolean; fitness: boolean; whatsapp?: string } }) {
  const tx = useT();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [allDepts, setAllDepts] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [onClose]);
  // Departments: the shop's own menu (with its sections) when set, else the categories.
  const depts: Panel["items"] = (menu.length ? menu.filter((m) => !/^\/(fitness|routine|skin-scan|christmas)\b/.test(m.href)) : departments.map((d) => ({ label: d.name, href: `/shop/${d.slug}/`, children: [] as MenuItem[] }))).map((m) => ({ label: m.label, href: m.href, children: m.children }));
  const shown = allDepts ? depts : depts.slice(0, 6);
  const programs: [string, string][] = [
    ...(extras.scan ? [["SuperScan · AI skin analysis", "/skin-scan/"] as [string, string]] : []),
    ...(extras.routine ? [["Skin routine finder", "/routine/"] as [string, string]] : []),
    ...(extras.fitness ? [["Workout & supplement plan", "/fitness/"] as [string, string]] : []),
    ["Gift cards", "/gift-cards/"],
    ["SuperYou Club (SuperYou offers)", "/club/"],
    ["Services & events", "/services/"],
  ];
  const help: [string, string][] = [
    ["Your account", "/account/"],
    ["Your orders, tracking & returns", "/account/"],
    ["Customer service", extras.whatsapp ? `https://wa.me/${extras.whatsapp}` : "/faq/"],
    ["Returns & refunds", "/policies/returns/"],
    ["SuperYou Guarantee", "/policies/guarantee/"],
    ["Conditions of sale", "/policies/marketplace-terms/"],
    ["Sell on SuperYou", "/sell/"],
    ["Seller portal", "/seller/"],
  ];
  const row = "flex min-h-[46px] w-full items-center justify-between px-6 text-start text-[15px] hover:bg-[#eaeded]";
  const Head = ({ t }: { t: string }) => <p className="px-6 pb-1 pt-4 text-[17px] font-bold text-ink">{tx(t)}</p>;
  const L = ({ label, href }: { label: string; href: string }) => <Link href={href} onClick={onClose} target={href.startsWith("http") ? "_blank" : undefined} className={row}>{tx(label)}</Link>;
  const chevron = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden className="text-muted"><path d="M9 6l6 6-6 6" /></svg>;

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={tx("Menu")}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <button onClick={onClose} aria-label={tx("Close menu")} className="absolute start-[min(85vw,365px)] top-3 ms-3 grid h-10 w-10 place-items-center text-white"><CloseIcon /></button>
      <div className="drawer-in absolute inset-y-0 start-0 flex w-[85vw] max-w-[365px] flex-col overflow-hidden bg-white text-ink">
        <Link href="/account/" onClick={onClose} className="flex h-14 shrink-0 items-center gap-3 bg-[#232f3e] px-6 text-lg font-bold text-white">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white/20 text-sm">👤</span>{tx("Hello, sign in")}
        </Link>
        <div className="relative flex-1 overflow-hidden">
          {/* Main panel */}
          <div className={`absolute inset-0 overflow-y-auto overscroll-contain pb-[calc(24px+env(safe-area-inset-bottom))] transition-transform duration-300 ${panel ? "-translate-x-full rtl:translate-x-full" : ""}`}>
            <Head t="Trending" />
            <L label="Best sellers" href="/shop/" />
            <L label="New arrivals" href="/shop/?sort=new" />
            <L label="Today's deals" href="/shop/?sale=1&sort=discount" />
            <hr className="my-2 border-line" />
            <Head t="Shop by department" />
            {shown.map((d) => d.children?.length ? (
              <button key={d.label} onClick={() => setPanel({ title: d.label, all: { label: `All ${d.label}`, href: d.href }, items: d.children!.map((c) => ({ label: c.label, href: c.href, children: c.children })) })} className={row}>{tx(d.label)}{chevron}</button>
            ) : <L key={d.label} label={d.label} href={d.href} />)}
            {depts.length > 6 && <button onClick={() => setAllDepts(!allDepts)} className={`${row} font-semibold text-brand-600`}>{allDepts ? tx("See less") : tx("See all")} <span>{allDepts ? "▴" : "▾"}</span></button>}
            <hr className="my-2 border-line" />
            <Head t="Shop by seller" />
            <L label="SuperYou" href="/shop/?seller=superyou" />
            {sellers.slice(0, 4).map((s) => <L key={s.slug} label={s.name} href={`/sellers/${s.slug}/`} />)}
            <L label="All sellers" href="/sellers/" />
            <hr className="my-2 border-line" />
            <Head t="Programs & features" />
            {programs.map(([l, h]) => <L key={l} label={l} href={h} />)}
            <hr className="my-2 border-line" />
            <Head t="Help & settings" />
            {help.map(([l, h]) => <L key={l} label={l} href={h} />)}
            <div className={`${row} hover:bg-transparent`}><span>{tx("Language")}</span><LangSwitch /></div>
          </div>
          {/* Second level: a department's sections */}
          <div className={`absolute inset-0 overflow-y-auto overscroll-contain bg-white pb-8 transition-transform duration-300 ${panel ? "translate-x-0" : "translate-x-full rtl:-translate-x-full"}`}>
            {panel && (
              <>
                <button onClick={() => setPanel(null)} className="flex min-h-[48px] w-full items-center gap-2 border-b border-line px-6 text-sm font-bold uppercase tracking-wide text-muted hover:bg-[#eaeded]">← {tx("Main menu")}</button>
                <p className="px-6 pb-1 pt-4 text-[17px] font-bold">{tx(panel.title)}</p>
                {panel.all && <L label={panel.all.label} href={panel.all.href} />}
                {panel.items.map((c) => c.children?.length ? (
                  <button key={c.label} onClick={() => setPanel({ title: c.label, all: { label: `All ${c.label}`, href: c.href }, items: c.children!.map((x) => ({ label: x.label, href: x.href, children: x.children })) })} className={row}>{tx(c.label)}{chevron}</button>
                ) : <L key={c.label} label={c.label} href={c.href} />)}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
