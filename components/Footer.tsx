"use client";
import { floatMode } from "@/lib/floating";

import { honest } from "@/lib/claims";
import { AppLinks } from "@/components/AppLinks";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Category } from "@/lib/data/catalog";
import { useSettings, useT } from "@/lib/site-context";
import { NewsletterForm } from "./NewsletterForm";
import { ChatIcon, GiftIcon, ShieldIcon, TruckIcon } from "./Icons";
import { CONTACT_PHONE } from "@/lib/shop-number";

export function TrustStrip() {
  const { trust } = useSettings();
  const icons = [<ShieldIcon key="s" />, <TruckIcon key="t" />, <GiftIcon key="g" />, <ChatIcon key="c" />];
  const items = trust.filter((t) => t.title).map((t, n) => ({ ...t, title: honest(t.title), text: honest(t.text), icon: icons[n % icons.length] }));
  if (!items.length) return null;
  return (
    <section className="trust-strip border-y border-line bg-brand-50">
      {/* Phones: one thin line. Desktop: four short columns. */}
      <ul className="container-x no-scrollbar flex gap-5 overflow-x-auto whitespace-nowrap py-2.5 text-[13px] md:hidden">
        {items.map((i) => <li key={i.title} className="flex shrink-0 items-center gap-1.5"><span className="text-brand-600 [&>svg]:h-4 [&>svg]:w-4">{i.icon}</span><b className="font-semibold">{i.title}</b><span className="text-muted">· {i.text}</span></li>)}
      </ul>
      <div className="container-x hidden grid-cols-4 gap-6 py-5 md:grid">
        {items.map((i) => (
          <div key={i.title} className="flex items-start gap-3">
            <span className="text-brand-600">{i.icon}</span>
            <div>
              <p className="text-sm font-semibold">{i.title}</p>
              <p className="text-xs text-muted">{i.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Footer({ categories }: { categories: Category[] }) {
  const tx = useT();
  const { store, pages, social, payments, footerMenu } = useSettings();
  const accepted = [payments.cod.enabled && tx("Cash on delivery"), payments.card.enabled && "Visa · Mastercard", payments.whish.enabled && "Whish"].filter(Boolean).join(" · ");
  const rawCols = footerMenu.length > 0
    ? footerMenu.slice(0, 3)
    : [
        { title: tx("Shop"), links: categories.filter((c) => c.menu !== false).map((c) => ({ label: c.name, href: `/shop/${c.slug}/` })) },
        { title: tx("Help"), links: [{ label: tx("About us"), href: "/pages/about/" }, ...Object.entries(pages).filter(([slug]) => slug !== "about").map(([slug, p]) => ({ label: p.title, href: `/pages/${slug}/` }))] },
      ];
  // Each link once: a page listed in two columns stays in the first.
  const seen = new Set<string>();
  const cols = rawCols.map((c) => ({ ...c, links: c.links.filter((l) => (seen.has(l.href) ? false : (seen.add(l.href), true))) })).filter((c) => c.links.length);
  const extra = [{ label: tx("FAQ"), href: "/faq/" }, { label: tx("Buying guides"), href: "/guides/" }, { label: tx("Brands A–Z"), href: "/brands/" }].filter((l) => !seen.has(l.href));
  const pill = "inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10";
  return (
    <footer className="site-footer bg-ink text-white/80">
      <div className={`container-x grid gap-6 py-8 md:gap-8 md:py-10 ${cols.length > 2 ? "lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.3fr]" : "md:grid-cols-4"}`}>
        {/* Who we are and how to reach us, in a few lines. */}
        <div>
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/superyou-mark.svg" alt="" aria-hidden loading="lazy" className="h-8 w-8 rounded-lg ring-1 ring-white/25" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/superyou-logo-white.svg" alt={store.name} loading="lazy" className="h-4 w-auto max-w-[70%]" />
          </div>
          <p className="mt-2 text-[13px] leading-snug">{store.tagline}</p>
          <p className="mt-2 text-xs text-white/60">{[store.address, store.openingHours].filter(Boolean).join(" · ")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {store.waChat && store.whatsapp && <a href={`https://wa.me/${store.whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white">{tx("WhatsApp")}</a>}
            <a href={`tel:${CONTACT_PHONE.replace(/\s/g, "")}`} className={pill}>{CONTACT_PHONE}</a>
            {store.email && !/example\.com$/i.test(store.email) && <a href={`mailto:${store.email}`} className={pill}>{tx("Email")}</a>}
            <Link href="/gift-cards/" className={pill}>🎁 {tx("Gift cards")}</Link>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {(["instagram", "facebook", "tiktok", "youtube"] as const).filter((k) => social[k]).map((k) => (
              <a key={k} href={social[k]} target="_blank" rel="noreferrer" className={pill}>
                {k === "tiktok" ? "TikTok" : k === "youtube" ? "YouTube" : k[0].toUpperCase() + k.slice(1)}
              </a>
            ))}
          </div>
          <AppLinks dark className="mt-3" />
        </div>
        {/* Link columns: folded on phones (tap to open), open on desktop. */}
        <div className="divide-y divide-white/10 border-y border-white/10 md:contents md:divide-y-0 md:border-0">
          {cols.map((col) => <FooterCol key={col.title} title={col.title} links={col.links} />)}
        </div>
        <div>
          <p className="mb-1 text-sm font-semibold text-white">{tx("Offers, new arrivals and skincare tips.")}</p>
          <NewsletterForm dark />
        </div>
      </div>
      <div className="border-t border-white/10 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-4 text-center text-xs text-white/60 md:pb-4">
        <p className="flex flex-wrap justify-center gap-x-3 gap-y-1">
          {extra.map((l) => <Link key={l.href} href={l.href} className="hover:text-white">{l.label}</Link>)}
          {accepted && <span>{tx("We accept:")} {accepted}</span>}
        </p>
        <p className="mt-1.5">
          © {new Date().getFullYear()} {store.name}
          <span className="mx-2" aria-hidden>·</span>
          Made by{" "}
          <a href="https://apostrophe.agency" target="_blank" rel="noopener" className="font-semibold tracking-wide text-white/70 underline-offset-2 hover:text-white hover:underline">
            APOSTROPHE&rsquo;
          </a>
          <a href="https://wa.me/96170797333" target="_blank" rel="noopener" aria-label="APOSTROPHE’ on WhatsApp" title="APOSTROPHE’ on WhatsApp" className="ms-1 inline-flex align-middle opacity-80 hover:opacity-100">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="#25D366" aria-hidden><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.88 9.88 0 0 0 12.04 2Zm5.8 14.16c-.24.68-1.42 1.3-1.95 1.34-.5.05-.97.23-3.27-.68-2.77-1.09-4.52-3.94-4.66-4.12-.13-.18-1.11-1.48-1.11-2.82 0-1.34.7-2 .95-2.27.25-.27.54-.34.72-.34h.52c.17 0 .39-.06.61.47.24.56.79 1.92.86 2.06.07.14.11.3.02.48-.09.18-.14.3-.27.46-.14.16-.29.36-.41.48-.14.14-.28.28-.12.56.16.27.71 1.17 1.52 1.9 1.05.93 1.93 1.22 2.2 1.36.27.14.43.11.59-.07.16-.18.68-.79.86-1.07.18-.27.36-.23.61-.14.25.09 1.58.75 1.85.88.27.14.45.2.52.32.07.11.07.66-.17 1.34Z" /></svg>
          </a>
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  const list = (
    <ul className="space-y-2 text-sm">
      {links.map((l) => (
        <li key={l.href}>
          <Link href={l.href} className="hover:text-white">{l.label}</Link>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <details className="group md:hidden">
        <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between text-sm font-semibold text-white">
          {title}
          <span aria-hidden className="text-white/60 transition group-open:rotate-45">+</span>
        </summary>
        <div className="pb-4">{list}</div>
      </details>
      <div className="hidden md:block">
        <p className="mb-3 font-semibold text-white">{title}</p>
        {list}
      </div>
    </>
  );
}
export function FloatingWidgets() {
  const { store } = useSettings();
  const path = usePathname() ?? "";
  // On product, bag and checkout pages the phone already shows a sticky buy bar and an
  // "Ask a pharmacist" button, so the floating chat button would only cover the page.
  const busy = floatMode(path) === "none";
  if (!store.waChat || !store.whatsapp) return null;
  return (
    <a
      href={`https://wa.me/${store.whatsapp}`}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat on WhatsApp"
      className={`fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] end-3 z-40 h-12 w-12 place-items-center rounded-full bg-[#25D366] text-white shadow-lg hover:scale-105 wa-launch md:bottom-5 md:end-5 md:h-14 md:w-14 hidden ${busy ? "" : "md:grid"}`}
    >
      <ChatIcon width={26} height={26} />
    </a>
  );
}
