import { HelpButton } from "@/components/HelpButton";
import { QuickHelpStrip } from "@/components/QuickHelp";
import { Advisor } from "@/components/Advisor";
import { CartDrawer } from "@/components/CartDrawer";
import { anthropicKey, getExtras } from "@/lib/extras";
import { shopImgDeep } from "@/lib/img-server";
import { FloatingWidgets, Footer, TrustStrip } from "@/components/Footer";
import { MobileTabBar, Motion, RefCapture, SignupPopup } from "@/components/Growth";
import { WaPricePopup } from "@/components/WaPricePopup";
import { LaunchOfferPopup } from "@/components/LaunchOfferPopup";
import { LAUNCH_OFFER, launchOfferItems } from "@/lib/launch-offer";
import { AnnouncementBar, Header } from "@/components/Header";
import { getTaxonomy } from "@/lib/catalog";
import { getLang } from "@/lib/i18n-server";
import { liveNav, shopNav } from "@/lib/live-nav";
import { ShopNavProvider } from "@/lib/site-context";
import { getSettings } from "@/lib/site-store";
import { translateDeep } from "@/lib/translate";
import { ShopProvider } from "@/lib/store";
import { ScrollCue } from "@/components/ScrollCue";
import { Presence } from "@/components/Presence";
import { WaChat } from "@/components/WaChat";
import { publicChat } from "@/lib/wa-chat-config";
import { getChatConfig, liveReady } from "@/lib/wa-chat";
import { BfStrip } from "@/components/BlackFriday";
import { WebOnly } from "@/components/WebOnly";
import { PageViews } from "@/components/PageViews";
import { bfPublic } from "@/lib/bf-public";
import { XmasStrip } from "@/components/Xmas";
import { XmasDanceLazy, XmasFxLazy } from "@/components/XmasLazy";
import { Suspense } from "react";
import { XmasStyle } from "@/components/XmasStyle";
import { xmasPublic } from "@/lib/xmas-store";
import { MARKET } from "@/lib/market-mode";
import { MarketHeader } from "@/components/market/MarketHeader";
import { MarketFooter, MarketTabBar, ShopOnlyNote } from "@/components/market/MarketChrome";

// Catalog lives in the database, so pages render on request and always show current data.
export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const launchItems = await launchOfferItems().catch(() => []);
  const nav = await liveNav();
  const tax = await getTaxonomy();
  // Only categories with something on sale (switching a source off hides its empty categories).
  const menus = await translateDeep(shopNav(await getSettings(), nav, tax, (await (await import("@/lib/growth-store")).getGrowth()).bulk.wholesale, await (await import("@/lib/promo-ctx")).promoCtx()), lang, ["label", "title", "text"]);
  const taxonomy = shopImgDeep(await translateDeep({ ...tax, categories: tax.categories.filter((c) => nav.categories.has(c.slug)), concerns: tax.concerns.filter((c) => nav.concerns.has(c.slug)) }, lang, ["name"]));
  const ai = (await getExtras()).advisor;
  // Website WhatsApp chat: plain button, pop-up card or live chat (Admin → WhatsApp → Website chat).
  const waOn = !!(await getSettings()).store.waChat;
  const chatCfg = waOn ? await getChatConfig().catch(() => null) : null;
  const chat = chatCfg && chatCfg.mode !== "button" ? await translateDeep(publicChat(chatCfg, liveReady()), lang, ["title", "greeting", "hours", "label", "text"]) : null;
  const aiCfg = ai.enabled && (await anthropicKey()) ? await translateDeep({ name: ai.name, greeting: ai.greeting, suggestions: ai.suggestions }, lang, ["greeting", "suggestions"]) : null;
  // Inside the iPhone app (its web pages say "SuperYouApp"): no site header, footer, tab bar or pop-ups; the app has its own.
  const bfNow = await bfPublic().catch(() => null);
  const bfOn = !!bfNow && bfNow.fx.strip && (bfNow.phase === "soon" || bfNow.phase === "live") && Date.parse(bfNow.endsAt) > Date.now();
  const xmas = await xmasPublic().catch(() => null);
  const marketSellers = MARKET ? [...(await (await import("@/lib/market")).sellers()).values()].filter((x) => x.status === "active").map((x) => ({ slug: x.slug, name: x.name, area: x.area })) : [];
  return (
    <ShopNavProvider nav={menus}>
    <ShopProvider>
      {xmas?.on && !MARKET && <XmasStyle x={xmas} />}
      {/* Inside the iPhone app (its web pages say "SuperYouApp"): no site header, footer, tab bar or pop-ups; the app has its own.
          The HTML is the same for app and web so pages can be cached; WebOnly and html[data-app] hide these in the app. */}
      <a href="#main" className="sr-only z-[100] rounded-full bg-ink px-4 py-2 text-sm font-bold text-white focus:not-sr-only focus:fixed focus:start-3 focus:top-3">{lang === "ar" ? "انتقل إلى المحتوى" : lang === "fr" ? "Aller au contenu" : "Skip to content"}</a>
      <WebOnly>
        {MARKET ? (
          <>
            <div className="truncate bg-[#0f1111] px-3 py-1 text-center text-[11px] text-white/80">Test copy: orders here are not delivered</div>
            <MarketHeader taxonomy={taxonomy} sellers={marketSellers} />
            <ShopOnlyNote />
          </>
        ) : (
          <>
        {bfOn ? <div className="min-h-[44px] bg-black sm:min-h-[48px]"><BfStrip /></div> : xmas?.strip ? <XmasStrip x={xmas} /> : <><BfStrip /><AnnouncementBar /></>}
        <Header taxonomy={taxonomy} xmasOn={!!xmas?.on} />
        <QuickHelpStrip />
          </>
        )}
      </WebOnly>
      <main id="main" tabIndex={-1} className="min-h-[60vh] outline-none">{children}</main>
      <WebOnly>
        {MARKET ? <MarketFooter categories={taxonomy.categories} /> : <><TrustStrip /><Footer categories={taxonomy.categories} /></>}
      </WebOnly>
      <CartDrawer />
      <WebOnly>
        {chat ? <WaChat cfg={chat} stacked={!!aiCfg} /> : waOn ? <FloatingWidgets /> : null}
        {/* Marketplace copy: one floating help button (WhatsApp); no pop-ups, scroll arrows or Christmas extras. */}
        {aiCfg && !MARKET && <Advisor cfg={aiCfg} merged={!!chat} />}
        {aiCfg && chat && !MARKET && <HelpButton aiName={aiCfg.name} />}
        <PageViews />
        {!MARKET && <SignupPopup />}
        {!MARKET && <WaPricePopup />}
        {launchItems.length > 0 && !MARKET && <LaunchOfferPopup items={launchItems} endsAt={LAUNCH_OFFER.endsAt} />}
        <RefCapture />
        <Motion />
        {!MARKET && <ScrollCue />}
        {MARKET ? <MarketTabBar /> : <MobileTabBar />}
        {xmas?.on && !MARKET && <XmasFxLazy x={xmas} />}
      </WebOnly>
      {/* The app opens the Christmas show and contest with ?dance=1 / ?contest=1; no launcher button in the app. */}
      {xmas?.dance && !MARKET && <Suspense fallback={null}><XmasDanceLazy x={xmas} /></Suspense>}
      <Presence />
    </ShopProvider>
    </ShopNavProvider>
  );
}
