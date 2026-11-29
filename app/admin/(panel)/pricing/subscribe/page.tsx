import { GrowthEditor } from "@/components/admin/GrowthEditor";
import { PricingTabs } from "@/components/admin/PricingTabs";
import { getGrowth } from "@/lib/growth-store";

export const dynamic = "force-dynamic";

export default async function Page() {
  return (
    <div>
      <PricingTabs />
      <GrowthEditor only="Subscribe & bulk" initial={await getGrowth()} aiReady={!!(await (await import("@/lib/extras")).anthropicKey())} emailReady={!!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)} />
    </div>
  );
}
