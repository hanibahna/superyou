import type { Metadata, Viewport } from "next";
import { AutoTranslate } from "@/components/AutoTranslate";
import { liveNav, shopNav } from "@/lib/live-nav";
import "./globals.css";
import { getIndex, getTaxonomy } from "@/lib/catalog";
import { publicGrowth } from "@/lib/growth";
import { getGrowth } from "@/lib/growth-store";
import { dirOf, type Lang } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { translateDeep } from "@/lib/translate";
import { layoutAttrs, layoutCss } from "@/lib/layouts";
import { fontVars } from "@/lib/fonts";
import { SiteProvider } from "@/lib/site-context";
import { getLayout, getMarketing, getRoutine, getSearchSettings, getSettings } from "@/lib/site-store";
import { publicTracking } from "@/lib/marketing";
import { Tracking } from "@/components/Tracking";
import { AppBridge } from "@/components/AppBridge";
import { buildPalette, paletteCss } from "@/lib/theme";
import { getTheme } from "@/lib/theme-store";
import { siteUrl } from "@/lib/site-url";

// Edge to edge on every iPhone and iPad (no white bars beside the notch in landscape);
// the layout pads itself with the safe areas instead.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export async function generateMetadata(): Promise<Metadata> {
  await getIndex();
  const s = await getSettings();
  const lang = await getLang();
  const loc = { en: "en_LB", fr: "fr_LB", ar: "ar_LB" } as const;
  return {
    metadataBase: new URL(siteUrl()),
    applicationName: s.store.name,
    title: { default: s.seo.title || `${s.store.name} – Original beauty & parapharmacy in Lebanon`, template: `%s – ${s.store.name}` },
    description: s.seo.description || "Original skincare, make-up, hair and baby care in Lebanon: La Roche-Posay, Vichy, CeraVe, Avène and more. Pharmacist advice, delivery all over Lebanon, pay on delivery.",
    // Shared links (WhatsApp, Instagram, Facebook) show the SuperYou card unless a page sets its own picture.
    openGraph: { type: "website", siteName: s.store.name, locale: loc[lang], alternateLocale: (Object.keys(loc) as (keyof typeof loc)[]).filter((l) => l !== lang).map((l) => loc[l]) },
    formatDetection: { telephone: false },
    twitter: { card: "summary_large_image" },
  };
}

// Colours, layout and settings come from the database (Admin), so render on request.
export const dynamic = "force-dynamic";

// Page bodies stay on the server; the browser only needs the titles of footer pages.
function publicSettings(s: Awaited<ReturnType<typeof getSettings>>, nav: Awaited<ReturnType<typeof liveNav>>, tax: Awaited<ReturnType<typeof getTaxonomy>>, wholesale: boolean, promo: import("@/lib/promo-clean").PromoCtx) {
  const pages = Object.fromEntries(Object.entries(s.pages).filter(([, p]) => p.footer !== false).map(([k, p]) => [k, { title: p.title, body: "" }]));
  // Menus only show categories that have products on sale (see lib/live-nav.ts).
  return { ...s, pages, ...shopNav(s, nav, tax, wholesale, promo) };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // One trip loads every configuration document the page needs, alongside the catalogue.
  await Promise.all([getIndex(), (await import("@/lib/db")).db.prefetch()]); // first run: loads the built-in catalog and store setup before anything is read
  const [theme, layout, settings, search, routine, growth, marketing] = await Promise.all([getTheme(), getLayout(), getSettings(), getSearchSettings(), getRoutine(), getGrowth(), getMarketing()]);
  const lang: Lang = await getLang();
  // Everything the site context needs, fetched together instead of one after another.
  const [navLive, taxNow, promo, uiExtra, labelsNow, methods, growthPub] = await Promise.all([
    liveNav(), getTaxonomy(), (await import("@/lib/promo-ctx")).promoCtx(),
    lang === "en" ? Promise.resolve(undefined) : (await import("@/lib/i18n-ui")).uiExtra(lang), shopLabels(lang), (await import("@/lib/payments")).checkoutMethods(),
    (async () => withShopsRead(publicGrowth(growth, !!(await (await import("@/lib/extras")).anthropicKey()))))(),
  ]);
  const frame = `:root{--frame-bg:${growth.images.frame === "grey" ? "#f5f5f5" : "#ffffff"};--frame-pad:${growth.images.padding}%}`;
  const palette = buildPalette(theme);
  return (
    <html suppressHydrationWarning className={fontVars} lang={lang} dir={dirOf(lang)} data-motion={growth.motion === false ? "off" : "on"} {...layoutAttrs(layout)}>
      <head>
        {/* iPhone app pages: mark <html data-app> before paint so the site chrome is hidden at once (see WebOnly). */}
        <script dangerouslySetInnerHTML={{ __html: "if(/SuperYouApp/.test(navigator.userAgent))document.documentElement.setAttribute('data-app','1')" }} />
        <style id="shop-theme" dangerouslySetInnerHTML={{ __html: paletteCss(palette) + layoutCss(layout) + frame }} />
        <meta name="theme-color" content={palette["brand-600"]} />
        {marketing.tracking.gsc && <meta name="google-site-verification" content={marketing.tracking.gsc} />}
        {/* One Meta code per verified domain (old and new address), separated by spaces or commas. */}
        {marketing.tracking.metaDomain.split(/[\s,]+/).filter(Boolean).map((c) => <meta key={c} name="facebook-domain-verification" content={c} />)}
        {marketing.tracking.bing && <meta name="msvalidate.01" content={marketing.tracking.bing} />}
        <meta name="geo.region" content="LB" />
        <meta name="geo.placename" content="Lebanon" />
      </head>
      <body>
        <SiteProvider value={{ settings: await translateDeep(publicSettings(settings, navLive, taxNow, growth.bulk.wholesale, promo), lang, ["label", "title", "text", "tagline", "estimate", "description"]), search: { predictive: search.predictive, popular: search.popular }, routineEnabled: routine.enabled, growth: await translateDeep(growthPub, lang, ["title", "text", "tabLabel", "cartExitText", "label", "hours", "perks", "lines", "returnsSummary"]), lang, ui: uiExtra, labels: labelsNow, prepaid: methods.some((m) => m.id !== "cod") }}>
          {children}
        </SiteProvider>
        {lang !== "en" && <AutoTranslate lang={lang} />}
        {/* No ad or analytics tags inside the iPhone app's web pages: the app does not track (App Store rules). */}
        <Tracking t={publicTracking(marketing)} />
        <AppBridge />
      </body>
    </html>
  );
}

/** Only shops the last price check could actually read are named as "checked". */
async function withShopsRead<T extends { superPriceShops: string[] }>(pg: T): Promise<T & { videoCalls: boolean; eventsOn: boolean }> {
  const ok = await (await import("@/lib/price-match")).shopsRead().catch(() => null);
  const svc = await (await import("@/lib/site-store")).getServices();
  const on = { videoCalls: svc.enabled && svc.videoCalls !== false, eventsOn: svc.enabled && svc.eventsOn !== false };
  const { shopCode } = await import("@/lib/shop-codes");
  const okCodes = ok?.map((s) => shopCode(s));
  const list = okCodes ? pg.superPriceShops.filter((s) => okCodes.includes(shopCode(s))) : pg.superPriceShops;
  // Shown as 3-letter codes, never full shop names.
  return { ...pg, ...on, superPriceShops: [...new Set(list.map((s) => shopCode(s)))] };
}


/** Product photo labels for the shop (texts translated, discount "{pct}" kept). */
async function shopLabels(lang: Lang) {
  const { getLabels } = await import("@/lib/site-store");
  const { publicLabels } = await import("@/lib/labels");
  const list = publicLabels(await getLabels());
  if (!list || lang === "en") return list;
  const words = await translateDeep(list.filter((l) => l.kind === "text"), lang, ["text"]);
  return list.map((l) => (l.kind === "text" ? words.find((w) => w.id === l.id) ?? l : l));
}
