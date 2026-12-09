import { Advisor } from "@/components/Advisor";
import { CartDrawer } from "@/components/CartDrawer";
import { anthropicKey, getExtras } from "@/lib/extras";
import { shopImgDeep } from "@/lib/img-server";
import { FloatingWidgets, Footer, TrustStrip } from "@/components/Footer";
import { MobileTabBar, Motion, RefCapture, SignupPopup } from "@/components/Growth";
import { WaPricePopup } from "@/components/WaPricePopup";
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
import { headers } from "next/headers";
import { bfPublic } from "@/lib/bf-public";
import { XmasFx, XmasStrip } from "@/components/Xmas";
import { DanceLauncher } from "@/components/XmasDance";
import { Suspense } from "react";
import { XmasStyle } from "@/components/XmasStyle";
import { xmasPublic } from "@/lib/xmas-store";

// Catalog lives in the database, so pages render on request and always show current data.
export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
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
  const inApp = /SuperYouApp/.test((await headers()).get("user-agent") ?? "");
  if (inApp)
    return (
      <ShopNavProvider nav={menus}>
        <ShopProvider>
          {xmas?.on && <XmasStyle x={xmas} />}
          <main className="min-h-[60vh] pb-10">{children}</main>
          <CartDrawer />
          <Presence />
          {/* The app opens the Christmas show and contest with ?dance=1 / ?contest=1; no launcher button in the app. */}
          {xmas?.dance && <Suspense fallback={null}><DanceLauncher x={xmas} app /></Suspense>}
        </ShopProvider>
      </ShopNavProvider>
    );
  return (
    <ShopNavProvider nav={menus}>
    <ShopProvider>
      {xmas?.on && <XmasStyle x={xmas} />}
      {bfOn ? <div className="min-h-[44px] bg-black sm:min-h-[48px]"><BfStrip /></div> : xmas?.strip ? <XmasStrip x={xmas} /> : <><BfStrip /><AnnouncementBar /></>}
      <Header taxonomy={taxonomy} />
      <main className="min-h-[60vh]">{children}</main>
      <TrustStrip />
      <Footer categories={taxonomy.categories} />
      <CartDrawer />
      {chat ? <WaChat cfg={chat} stacked={!!aiCfg} /> : waOn ? <FloatingWidgets /> : null}
      {aiCfg && <Advisor cfg={aiCfg} />}
      <SignupPopup />
      <WaPricePopup />
      <RefCapture />
      <Motion />
      <ScrollCue />
      <MobileTabBar />
      {xmas?.on && <XmasFx x={xmas} />}
      {xmas?.dance && <Suspense fallback={null}><DanceLauncher x={xmas} /></Suspense>}
      <Presence />
    </ShopProvider>
    </ShopNavProvider>
  );
}
