import { siteUrl } from "@/lib/site-url";
import { liveProducts } from "@/lib/pricing";
import { readDoc, writeDoc } from "@/lib/site-store";

// IndexNow tells Bing (which feeds Copilot and ChatGPT search), Yandex, Seznam and Naver about new and
// changed pages straight away instead of waiting for them to crawl. The key is public by design: it is
// served at /indexnow.txt so the search engines can check the pings come from us.
export const INDEXNOW_KEY = process.env.INDEXNOW_KEY || "c9612af9ce9896e18ca4918bc499e2e1";

/** Sends the pages that changed since the last ping (all pages on the first run). Skipped while the shop is private. */
export async function pingChanged(): Promise<number> {
  if ((await import("@/lib/admin-session")).sitePassword()) return 0; // locked shop: search engines would only see the password page
  const base = siteUrl();
  const last = (await readDoc<{ at: string }>("indexnow:last", { at: "" }).catch(() => ({ at: "" }))).at;
  const { list } = await liveProducts();
  const urls = new Set<string>();
  if (!last) ["/", "/shop/", "/brands/", "/routine/", "/club/", "/gift-cards/"].forEach((u) => urls.add(base + u));
  for (const p of list) if (!last || (p.updatedAt && p.updatedAt > last)) urls.add(`${base}/products/${p.slug}/`);
  const all = [...urls];
  for (let i = 0; i < all.length; i += 10_000) {
    const r = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(base).host, key: INDEXNOW_KEY, keyLocation: `${base}/indexnow.txt`, urlList: all.slice(i, i + 10_000) }),
    });
    if (!r.ok && r.status !== 202) throw new Error(`IndexNow ${r.status}`);
  }
  await writeDoc("indexnow:last", { at: new Date().toISOString() });
  return all.length;
}
