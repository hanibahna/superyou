"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useShop } from "@/lib/store";
import { useSettings, useT } from "@/lib/site-context";
import { BUSINESS_ADDRESS } from "@/lib/business";

// Marketplace copy: footer, phone tab bar and the "SuperYou offers only" note on shop-only programmes.

export function MarketFooter({ categories }: { categories: { slug: string; name: string; menu?: boolean }[] }) {
  const tx = useT();
  const { store } = useSettings();
  const cols: [string, [string, string][]][] = [
    ["Shop", [["Today's deals", "/shop/?sale=1&sort=discount"], ["Best sellers", "/shop/"], ["New arrivals", "/shop/?sort=new"], ...categories.filter((c) => c.menu !== false).slice(0, 6).map((c) => [c.name, `/shop/${c.slug}/`] as [string, string]), ["Brands A–Z", "/brands/"], ["All sellers", "/sellers/"]]],
    ["Sell on SuperYou", [["Start selling", "/sell/"], ["Seller Central", "/seller/"], ["Seller Agreement", "/policies/seller-agreement/"], ["Fees", "/sell/"]]],
    ["Help", [["Your orders & returns", "/account/"], ["Returns & refunds", "/policies/returns/"], ["SuperYou Guarantee", "/policies/guarantee/"], ["Conditions of sale", "/policies/marketplace-terms/"], ["FAQ", "/faq/"], ["Privacy policy", "/pages/privacy-policy/"]]],
    ["SuperYou", [["About us", "/pages/about/"], ["Contact us", "/pages/contact/"], ["Buying guides", "/guides/"]]],
  ];
  return (
    <footer className="site-footer bg-[#232f3e] text-white/80">
      <a href="#main" className="block bg-[#37475a] py-3 text-center text-sm text-white hover:bg-[#485769]">{tx("Back to top")}</a>
      <div className="container-x grid grid-cols-2 gap-8 py-10 md:grid-cols-4">
        {cols.map(([title, links]) => (
          <div key={title}>
            <p className="mb-3 font-bold text-white">{tx(title)}</p>
            <ul className="space-y-1.5 text-sm">{links.map(([l, h]) => <li key={l}><Link href={h} className="hover:underline">{tx(l)}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-wrap items-center justify-between gap-3 py-5 text-xs text-white/60">
          <p>{store.name} marketplace · {BUSINESS_ADDRESS}{store.whatsapp ? ` · WhatsApp +${store.whatsapp}` : ""}</p>
          <p>Pay on delivery · Every order covered by the SuperYou Guarantee</p>
        </div>
      </div>
    </footer>
  );
}

const icon = (d: string) => <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

/** Phone tab bar: Home · Categories · Deals · Bag · Account. */
export function MarketTabBar() {
  const tx = useT();
  const path = usePathname();
  const { count, setDrawerOpen } = useShop();
  if (path.startsWith("/checkout") || path.startsWith("/seller")) return null;
  const on = (p: string) => (p === "/" ? path === "/" : path.startsWith(p)) ? "text-[#007185]" : "text-ink/70";
  const item = "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(58px+env(safe-area-inset-bottom))] border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label={tx("Shortcuts")}>
      <Link href="/" className={`${item} ${on("/")}`}>{icon("M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z")}{tx("Home")}</Link>
      <Link href="/shop/" className={`${item} ${on("/shop")}`}>{icon("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z")}{tx("Categories")}</Link>
      <Link href="/shop/?sale=1&sort=discount" className={`${item} text-ink/70`}>{icon("M20 12l-8 8-8-8V4h8zM8 8h.01")}{tx("Deals")}</Link>
      <button onClick={() => setDrawerOpen(true)} className={`${item} relative text-ink/70`}>{icon("M6 7h12l-1 13H7zM9 7a3 3 0 016 0")}{tx("Bag")}{count > 0 && <span className="absolute end-[calc(50%-18px)] top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#f5a524] px-1 text-[10px] font-bold text-ink">{count}</span>}</button>
      <Link href="/account/" className={`${item} ${on("/account")}`}>{icon("M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0")}{tx("Account")}</Link>
    </nav>
  );
}

/** Shop-only programmes (Club, rewards, SuperPrice, advent): say they cover SuperYou's own offers. */
export function ShopOnlyNote() {
  const path = usePathname();
  if (!/^\/(?:(?:ar|fr)\/)?(club|rewards|superprice|advent|plans|subscription)(\/|$)/.test(path)) return null;
  return <div className="bg-[#fffaf0] px-3 py-2 text-center text-xs text-ink">This programme applies to items <b>sold by SuperYou</b>. Items from other sellers on SuperYou are not included.</div>;
}
