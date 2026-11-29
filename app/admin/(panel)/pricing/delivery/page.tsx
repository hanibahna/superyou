import { PricingTabs } from "@/components/admin/PricingTabs";
import { SettingsEditor } from "@/components/admin/SettingsEditor";
import { getSettings } from "@/lib/site-store";

export const dynamic = "force-dynamic";

export default async function DeliveryFeesPage() {
  return (
    <div>
      <PricingTabs />
      <SettingsEditor only="Delivery" initial={await getSettings()} />
    </div>
  );
}
