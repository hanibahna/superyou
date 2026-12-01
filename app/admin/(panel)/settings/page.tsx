import { SettingsEditor } from "@/components/admin/SettingsEditor";
import { AdminAiToggle } from "@/components/admin/AdminAiToggle";
import { currentAdmin } from "@/lib/admin-auth";
import { getAiOn } from "@/lib/admin-ai-flag";
import { can } from "@/lib/roles";
import { getSettings } from "@/lib/site-store";

export default async function SettingsPage() {
  const me = await currentAdmin();
  return (
    <>
      <AdminAiToggle initial={await getAiOn()} canEdit={!!me && can(me.role, "settings")} />
      <SettingsEditor initial={await getSettings()} />
    </>
  );
}
