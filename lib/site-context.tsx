"use client";

// Public site settings available to every client component (no secrets in here).

import { createContext, useContext } from "react";
import fragmentKeys from "@/lib/i18n-fragments.json";
import { defaultGrowth, publicGrowth, type PublicGrowth } from "@/lib/growth";
import { tr, type Lang } from "@/lib/i18n";
import { defaultSettings, defaultSearchSettings, type Settings } from "@/lib/site";

export type PublicSite = {
  settings: Settings;
  search: { predictive: boolean; popular: string[] };
  routineEnabled: boolean;
  growth: PublicGrowth & { videoCalls?: boolean; eventsOn?: boolean };
  lang: Lang;
  ui?: Record<string, string>; // saved translations for interface text not in the dictionary
  labels?: import("@/lib/labels").PublicLabel[]; // product photo labels (Admin → Product labels)
  /** A way to pay at checkout other than cash on delivery is switched on (card, Whish). */
  prepaid?: boolean;
};

const Ctx = createContext<PublicSite>({ settings: defaultSettings, search: { predictive: defaultSearchSettings.predictive, popular: defaultSearchSettings.popular }, routineEnabled: true, growth: publicGrowth(defaultGrowth), lang: "en" });

const FRAGMENTS = new Set<string>(fragmentKeys as string[]);

export function SiteProvider({ value, children }: { value: PublicSite; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The shop's own copy of the menus, worked out on every shop page load so they always match
 *  what's switched on (the outer frame can be kept from an earlier admin page). */
export function ShopNavProvider({ nav, children }: { nav: Pick<PublicSite["settings"], "menu" | "footerMenu" | "announcement">; children: React.ReactNode }) {
  const v = useContext(Ctx);
  return <Ctx.Provider value={{ ...v, settings: { ...v.settings, ...nav } }}>{children}</Ctx.Provider>;
}

export const useSite = () => useContext(Ctx);
export const useSettings = () => useContext(Ctx).settings;
export const useGrowth = () => useContext(Ctx).growth;
export const usePrepaid = () => !!useContext(Ctx).prepaid;
/** Translate UI text for the visitor's language: const t = useT(); t("Add to cart") */
export function useT() {
  const { lang, ui } = useContext(Ctx);
  // Pieces of sentences stay in English here: the whole sentence is translated as one on the page (AutoTranslate),
  // so each language can use its own word order.
  return (s: string) => { if (lang !== "en" && FRAGMENTS.has(s)) return s; const d = tr(lang, s); return d === s && ui ? ui[s] ?? ui[s.trim()] ?? s : d; };
}
export const useLang = () => useContext(Ctx).lang;
export const useLabels = () => useContext(Ctx).labels;
