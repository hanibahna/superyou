import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VideoWall } from "@/components/Video";
import { liveCards } from "@/lib/listing";
import { getSettings, getVideoLibrary } from "@/lib/site-store";
import { getT } from "@/lib/i18n-server";

// The link for the TikTok bio: the latest videos, each with its products to add to the bag.
// Visits arrive tagged as TikTok traffic so sales show under TikTok in the reports.
export const metadata: Metadata = { title: "As seen on TikTok", robots: { index: false } };

export default async function TikTokPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  // TikTok account off on the website (Settings → Social → TikTok empty): the bio page goes to the shop.
  if (!(await getSettings()).social.tiktok) redirect("/shop/");
  if (!sp.utm_source) redirect("/tiktok/?utm_source=tiktok&utm_medium=social&utm_campaign=bio");
  const [lib, cards, t] = await Promise.all([getVideoLibrary(), liveCards(), getT()]);
  const live = new Set(cards.map((c) => c.slug));
  const on = lib.items.filter((v) => v.enabled);
  const tt = on.filter((v) => v.source?.startsWith("tiktok:") || /tiktok\.com/.test(v.url));
  // Videos with products in stock first, then the rest; newest first within each.
  const vids = (tt.length ? tt : on).map((v) => ({ ...v, products: v.products.filter((s) => live.has(s)) }))
    .sort((a, b) => Number(b.products.length > 0) - Number(a.products.length > 0) || b.addedAt.localeCompare(a.addedAt)).slice(0, 30);
  const shop = Object.fromEntries(cards.filter((c) => vids.some((v) => v.products.includes(c.slug))).map((c) => [c.slug, c]));
  return (
    <div className="container-x py-6">
      <h1 className="text-2xl font-bold">{t("As seen on TikTok")}</h1>
      <p className="mt-1 text-sm text-muted">{t("Tap a product under a video to add it to your bag. Delivered across Lebanon, pay when it arrives.")}</p>
      {vids.length ? <VideoWall videos={vids} shop={shop} /> : <p className="mt-6 text-muted">{t("New videos coming soon.")}</p>}
    </div>
  );
}
