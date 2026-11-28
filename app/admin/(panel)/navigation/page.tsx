import { NavigationEditor } from "@/components/admin/NavigationEditor";
import { getTaxonomy } from "@/lib/catalog";
import { liveNav, shopNav } from "@/lib/live-nav";
import { getSettings } from "@/lib/site-store";

export const dynamic = "force-dynamic";

export default async function NavigationPage() {
  const [settings, tax, nav] = await Promise.all([getSettings(), getTaxonomy(), liveNav()]);
  const live = shopNav(settings, nav, tax).menu;
  return <NavigationEditor initial={settings} taxonomy={tax} live={live} />;
}
