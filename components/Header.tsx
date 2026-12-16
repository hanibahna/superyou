"use client";

import { honest } from "@/lib/claims";
import { ScanIcon } from "./ScanIcon";
import { createPortal } from "react-dom";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Category, Taxonomy } from "@/lib/data/catalog";
import { useGrowth, useSettings, useSite, useT } from "@/lib/site-context";
import { useShop } from "@/lib/store";
import { BagIcon, CloseIcon, HeartIcon, MenuIcon, UserIcon } from "./Icons";
import { LangSwitch } from "./Growth";
import { MegaMenu, MobileMenu } from "./MegaMenu";
import { SearchBox } from "./SearchBox";
import { BrandList } from "./BrandList";

export function AnnouncementBar() {
  const tx = useT();
  const { announcement: a, store, social } = useSettings();
  const { club } = useGrowth();
  if (!a.enabled || !a.text) return null;
  return (
    <div className="announce bg-brand-600 text-white">
      <div className="container-x flex h-9 items-center justify-between text-xs">
        {a.showContacts && store.phone ? (
          <span className="hidden gap-4 sm:flex">
            <a href={`tel:${store.phone.replace(/\s/g, "")}`} className="opacity-90 hover:opacity-100">{store.phone}</a>
            {store.waChat && store.whatsapp && <a href={`https://wa.me/${store.whatsapp}`} target="_blank" rel="noreferrer" className="font-semibold opacity-90 hover:opacity-100">{tx("WhatsApp chat")}</a>}
          </span>
        ) : <span className="hidden sm:block" />}
        {a.link ? (
          <Link href={a.link} className="mx-auto truncate font-medium underline-offset-2 hover:underline sm:mx-0">{honest(a.text)}</Link>
        ) : (
          <p className="mx-auto truncate font-medium sm:mx-0">{honest(a.text)}</p>
        )}
        <div className="hidden gap-3 opacity-90 sm:flex">
          {club.enabled && <Link href="/rewards/" className="font-semibold">{club.name} &amp; rewards</Link>}
          {a.showContacts && (["instagram", "facebook", "tiktok", "youtube"] as const).filter((k) => social[k]).map((k) => (
            <a key={k} href={social[k]} target="_blank" rel="noreferrer" className="capitalize">{k === "tiktok" ? "TikTok" : k === "youtube" ? "YouTube" : k}</a>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Header({ taxonomy: { categories: all, concerns }, xmasOn = false }: { taxonomy: Taxonomy; xmasOn?: boolean }) {
  const growthFlags = useGrowth();
  const tx = useT();
  const { count, wishlist, setDrawerOpen } = useShop();
  const { settings, routineEnabled, growth } = useSite();
  const scanOn = !!growth?.skinScan?.enabled;
  // Sports nutrition is in the menu: the header also offers the workout & supplement plan (/fitness/).
  const sportsOn = settings.menu.some((m) => /sports-nutrition|fitness/i.test(m.href));
  // Desktop menu row: the Workout plan has its own button, so its top-level menu item isn't repeated.
  const desktopMenu = sportsOn ? settings.menu.filter((m) => !/^\/fitness\/?(#.*)?$/.test(m.href)) : settings.menu;
  const t = useT();
  const store = settings.store;
  const [menuOpen, setMenuOpenRaw] = useState(false);
  const [brandsOpen, setBrandsOpen] = useState(false);
  const setMenuOpen = (v: boolean) => (setMenuOpenRaw(v), v || setBrandsOpen(false));
  const path = usePathname();
  // Phones: once the shopper scrolls, the header slims down (smaller logo row, no category chips),
  // so more of the screen shows products. Hysteresis stops it flickering at the threshold.
  const [slim, setSlim] = useState(false);
  // Things that stick under the header (the home "Shop quickly" row) follow its real height.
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
  useEffect(() => {
    const on = () => setSlim((v) => (v ? scrollY > 24 : scrollY > 140));
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  const categories = all.filter((c) => c.menu !== false);
  const groupFor = (slug: string, g?: Category["concernGroup"]) =>
    g !== undefined ? g : slug === "hair" ? "hair" : slug === "supplements" ? "wellness" : slug === "skincare" ? "skin" : "";

  return (
    <header ref={hdr} data-slim={slim ? "" : undefined} className="site-header group/hdr sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <div className="hdr-row container-x flex h-16 items-center gap-4 transition-[height] duration-200 group-data-[slim]/hdr:h-12 md:h-[72px] md:group-data-[slim]/hdr:h-[72px] lg:h-[60px] lg:group-data-[slim]/hdr:h-[60px]">
        <button className="-ms-2.5 grid h-11 w-11 place-items-center lg:hidden" onClick={() => setMenuOpen(true)} aria-label={tx("Open menu")}>
          <MenuIcon />
        </button>
        <Link href="/" aria-label={`${store.name} home`} className="hdr-logo flex shrink-0 items-center gap-2 md:gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/superyou-mark.svg" alt="" aria-hidden className="h-7 w-7 rounded-md ring-1 ring-white/25 md:h-9 md:w-9" />
          <span className="grid justify-items-stretch gap-[3px] xl:block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/superyou-logo.svg" alt={store.name} className="logo-on-light h-5 w-auto md:h-7" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/superyou-logo-white.svg" alt="" aria-hidden className="logo-on-dark h-5 w-auto md:h-7" />
          </span>
        </Link>

        <SearchBox className="hdr-search ms-4 me-2 hidden max-w-3xl flex-1 lg:block xl:ms-8" />

        <nav className="-me-2.5 ms-auto flex items-center gap-1 lg:ms-0 lg:gap-2">
          <LangSwitch className="hidden px-1 text-sm hover:text-brand-600 sm:block" />
          <Link href="/account/" className="hidden h-11 items-center gap-1.5 px-2 text-[13px] font-semibold hover:text-brand-600 xl:flex">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM17 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" /></svg>
            {t("Track order")}
          </Link>
          <Link href="/account/" aria-label={tx("Account")} className="hidden grid h-11 w-11 place-items-center hover:text-brand-600 sm:grid">
            <UserIcon />
          </Link>
          <Link href="/wishlist/" aria-label={tx("Wishlist")} className="relative grid h-11 w-11 place-items-center hover:text-brand-600">
            <HeartIcon />
            {wishlist.length > 0 && <Badge n={wishlist.length} />}
          </Link>
          <button onClick={() => setDrawerOpen(true)} aria-label={tx("Bag")} className="hdr-bag relative grid h-11 w-11 place-items-center hover:text-brand-600">
            <BagIcon data-bag />
            {count > 0 && <Badge n={count} />}
          </button>
        </nav>
      </div>
      {/* Phones: search sits in plain view under the logo on every page (not at checkout). */}
      {!/^\/checkout/.test(path ?? "") && <div className="container-x pb-2 lg:hidden"><SearchBox /></div>}
      {/* Phones: what we sell, one swipe row under the search (the desktop menu, as chips). */}
      {/* Home: the aisle chips are the "Shop quickly" row on the page itself, which stays under the header. */}

      {/* Desktop category nav with mega menu */}
      {settings.menu.length > 0 ? (
        <MegaMenu items={desktopMenu} extra={<>{/* Desktop: Offers and (in season) Christmas, which were only in the phone menu. */}{!settings.menu.some((m) => /sort=discount|sale=1|offers?|deals?/i.test(`${m.href} ${m.label}`)) && <li className="h-full"><Link href="/shop/?sale=1" className="flex h-full items-center font-semibold text-sale hover:underline">{t("Offers")}</Link></li>}{xmasOn && !settings.menu.some((m) => /christmas/i.test(m.href)) && <li className="h-full"><Link href="/christmas/" className="flex h-full items-center font-semibold text-[#a3202c] hover:underline">🎄 {t("Christmas")}</Link></li>}{scanOn && <li className="ml-auto h-full"><Link href="/skin-scan/" className="flex h-full items-center"><span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[12.5px] font-semibold text-ink transition hover:border-[#9b2c50]"><span className="text-[#9b2c50]"><ScanIcon size={16} /></span>{t("SuperScan")}</span></Link></li>}{routineEnabled ? <li className={`${scanOn ? "-ms-2 xl:-ms-4" : "ml-auto"} h-full`}><Link href="/routine/" className="flex h-full items-center"><span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[12.5px] font-semibold text-ink transition hover:border-brand-600"><svg className="text-brand-600" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5h10M9 12h10M9 19h10M4 5h.01M4 12h.01M4 19h.01" /></svg>{t("Skin routine")}</span></Link></li> : null}{sportsOn ? <li className={`${scanOn || routineEnabled ? "-ms-2 xl:-ms-4" : "ml-auto"} h-full`}><Link href="/fitness/" className="flex h-full items-center"><span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[12.5px] font-semibold text-ink transition hover:border-brand-600"><span aria-hidden>💪</span>{t("Workout plan")}</span></Link></li> : null}{settings.store.waChat && settings.store.whatsapp ? <li className={`${scanOn || routineEnabled ? "-ms-2 xl:-ms-4" : "ml-auto"} hidden h-full 2xl:block`}><a href={`https://wa.me/${settings.store.whatsapp}?text=${encodeURIComponent(t("Hi, I'd like advice from a pharmacist"))}`} target="_blank" rel="noreferrer" className="flex h-full items-center"><span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[13px] font-semibold text-ink transition hover:border-[#1ebe5b]"><svg className="text-[#1ebe5b]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20l1.3-3.9A8 8 0 1112 20a8 8 0 01-3.9-1z" /></svg>{t("Pharmacist")}</span></a></li> : null}<li className="h-full xl:hidden"><Link href="/account/" className="ms-1 flex h-full items-center text-[13px] font-semibold text-ink hover:underline">{t("Track order")}</Link></li></>} />
      ) : (
      <nav className="hidden border-t border-line lg:block">
          <ul className="container-x no-scrollbar flex h-11 items-center gap-5 whitespace-nowrap text-sm font-medium xl:gap-7">
            {categories.map((c) => { const grp = groupFor(c.slug, c.concernGroup); return (
              <li key={c.slug} className="group relative h-full">
                <Link href={`/shop/${c.slug}/`} className="flex h-full items-center hover:text-brand-600">
                  {c.name}
                </Link>
                {grp && concerns.some((k) => k.group === grp) && (
                  <div className="invisible absolute left-0 top-full z-50 w-64 rounded-b-xl border border-line bg-white p-4 opacity-0 shadow-lg transition group-hover:visible group-hover:opacity-100">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{tx("Shop by concern")}</p>
                    <ul className="space-y-1.5">
                      {concerns
                        .filter((k) => k.group === grp)
                        .map((k) => (
                          <li key={k.slug}>
                            <Link href={`/shop/?category=${c.slug}&concern=${k.slug}`} className="hover:text-brand-600">
                              {k.name}
                            </Link>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </li>
            ); })}
            {routineEnabled && (
              <li className="ml-auto">
                <Link href="/routine/" className="font-semibold text-brand-600">{tx("Skin routine")}</Link>
              </li>
            )}
            {sportsOn && (
              <li className={routineEnabled ? "" : "ml-auto"}>
                <Link href="/fitness/" className="font-semibold text-brand-600">💪 {tx("Workout plan")}</Link>
              </li>
            )}
            <li className={routineEnabled || sportsOn ? "" : "ml-auto"}>
              <Link href="/shop/?sale=1" className="font-semibold text-sale">
                {tx("Offers")}
              </Link>
            </li>
          </ul>
        </nav>
      )}

      {/* Mobile drawer: full screen, sliding panels, big tap targets */}
      {menuOpen && createPortal(
        <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label={tx("Menu")}>
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="drawer-in absolute inset-y-0 start-0 flex w-full max-w-md flex-col bg-white">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/superyou-mark.svg" alt="" aria-hidden className="h-7 w-7 rounded-md" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/superyou-logo.svg" alt={store.name} className="h-5 w-auto" />
              </span>
              <div className="flex items-center gap-2">
                <LangSwitch />
                <button onClick={() => setMenuOpen(false)} aria-label={tx("Close menu")} className="tap grid w-11 place-items-center"><CloseIcon /></button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3">
              <SearchBox className="mb-4" onDone={() => setMenuOpen(false)} />
              <div className="mb-4 grid grid-cols-2 gap-2">
                {routineEnabled && (
                  <Link href="/routine/" onClick={() => setMenuOpen(false)} className="glow-pill relative rounded-2xl bg-ink p-3 text-white">
                    <span className="new-pill absolute end-2 top-2">NEW</span>
                    <span className="block text-lg">✨</span><span className="text-sm font-semibold">{tx("Skin routine")}</span>
                  </Link>
                )}
                {sportsOn && (
                  <Link href="/fitness/" onClick={() => setMenuOpen(false)} className="relative rounded-2xl bg-brand-50 p-3">
                    <span className="new-pill absolute end-2 top-2">NEW</span>
                    <span className="block text-lg">💪</span><span className="text-sm font-semibold">{tx("Workout plan")}</span>
                  </Link>
                )}
                {growth.skinScan.enabled && (
                  <Link href="/skin-scan/" onClick={() => setMenuOpen(false)} className="relative rounded-2xl bg-brand-50 p-3">
                    <span className="new-pill absolute end-2 top-2">AI</span>
                    <span className="block text-lg">📸</span><span className="text-sm font-semibold">{tx("SuperScan")}</span>
                  </Link>
                )}
                <Link href="/shop/?sale=1" onClick={() => setMenuOpen(false)} className="rounded-2xl bg-[#fbeef2] p-3"><span className="block text-lg">%</span><span className="text-sm font-semibold text-sale">{tx("Offers")}</span></Link>
                <Link href="/shop/?sort=new" onClick={() => setMenuOpen(false)} className="rounded-2xl bg-[#f5f5f5] p-3"><span className="block text-lg">★</span><span className="text-sm font-semibold">{tx("New arrivals")}</span></Link>
              </div>
              {brandsOpen ? (
                <BrandList onBack={() => setBrandsOpen(false)} onNavigate={() => setMenuOpen(false)} />
              ) : settings.menu.length > 0 ? (
                <MobileMenu
                  onBrands={() => setBrandsOpen(true)}
                  items={settings.menu}
                  onNavigate={() => setMenuOpen(false)}
                  footer={
                    <div className="mt-4 space-y-1 border-t border-line pt-3 text-[15px]">
                      {[[growthFlags.eventsOn === false ? "Services" : "Services & Events", "/services/"], ...(growthFlags.wholesale ? [["Wholesale", "/wholesale/"]] : []), ["SuperYou Club", "/club/"], ["Your rewards", "/rewards/"], ["My account", "/account/"], ["Wishlist", "/wishlist/"]].map(([l, h]) => (
                        <Link key={h} href={h} onClick={() => setMenuOpen(false)} className="flex min-h-[48px] items-center">{tx(l)}{h === "/wishlist/" && wishlist.length > 0 ? ` (${wishlist.length})` : ""}</Link>
                      ))}
                      {store.waChat && <a href={`https://wa.me/${store.whatsapp}`} target="_blank" rel="noreferrer" className="mt-2 flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#25D366] font-semibold text-white">{tx("WhatsApp us")}</a>}
                      <a href={`tel:${store.phone.replace(/\s/g, "")}`} className="flex min-h-[48px] items-center justify-center rounded-full border border-line font-semibold" dir="ltr">{store.phone}</a>
                    </div>
                  }
                />
              ) : (
                <ul className="divide-y divide-line">
                  {categories.map((c) => (
                    <li key={c.slug}><Link onClick={() => setMenuOpen(false)} href={`/shop/${c.slug}/`} className="flex min-h-[52px] items-center font-semibold">{c.name}</Link></li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      , document.body)}
      <span aria-hidden className="xmas-lights" />
    </header>
  );
}

function Badge({ n }: { n: number }) {
  return (
    <span className="absolute right-0.5 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-white">
      {n}
    </span>
  );
}

