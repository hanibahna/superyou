// Shared bits for the guide and FAQ pages: translate a batch of strings once, and the JSON-LD script tag.
import { translateMany } from "@/lib/translate";
import type { Lang } from "@/lib/i18n";

export async function tr(lang: Lang, texts: string[]) {
  if (lang === "en") return (s: string) => s;
  const m = await translateMany(texts.filter(Boolean), lang);
  return (s: string) => m.get(s) ?? s;
}

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
