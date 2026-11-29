import "server-only";
import { cookies, headers } from "next/headers";
import { isLang, tr, type Lang } from "@/lib/i18n";

/** Visitor's language on the server: /fr/… or /ar/… address first, then the saved choice. */
export async function getLang(): Promise<Lang> {
  const h = (await headers()).get("x-lang");
  if (isLang(h)) return h;
  const c = (await cookies()).get("lang")?.value;
  return isLang(c) ? c : "en";
}

export async function getT() {
  const lang = await getLang();
  const ui = lang === "en" ? {} : await (await import("@/lib/i18n-ui")).uiExtra(lang);
  const frag = new Set<string>((await import("@/lib/i18n-fragments.json")).default as string[]);
  // Pieces of sentences stay in English here; the whole sentence is translated as one on the page (AutoTranslate).
  return (s: string) => { if (lang !== "en" && frag.has(s)) return s; const d = tr(lang, s); return d === s ? ui[s] ?? ui[s.trim()] ?? s : d; };
}
