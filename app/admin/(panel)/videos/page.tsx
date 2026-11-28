import { VideoLibraryEditor } from "@/components/admin/VideoLibraryEditor";
import { getAllProducts, getTaxonomy } from "@/lib/catalog";
import { getSettings, getVideoLibrary } from "@/lib/site-store";
import { getTikTok, redirectUri, tiktokConfigured } from "@/lib/tiktok";

export const dynamic = "force-dynamic";

export default async function VideosPage({ searchParams }: { searchParams: Promise<{ tiktok?: string }> }) {
  const [lib, tax, all, settings, acct, sp] = await Promise.all([getVideoLibrary(), getTaxonomy(), getAllProducts(), getSettings(), getTikTok(), searchParams]);
  const brands = Array.from(new Set(all.map((p) => p.brand))).sort((a, b) => a.localeCompare(b));
  const tt = {
    configured: tiktokConfigured(), redirect: redirectUri(), message: sp.tiktok,
    account: acct ? { name: acct.name, avatar: acct.avatar, profileUrl: acct.profileUrl, connectedAt: acct.connectedAt, lastSync: acct.lastSync, lastError: acct.lastError } : undefined,
    videos: lib.items.filter((v) => v.source?.startsWith("tiktok:")).length,
  };
  return <VideoLibraryEditor initial={lib} taxonomy={tax} brands={brands} tiktok={settings.social.tiktok} tt={tt} />;
}
