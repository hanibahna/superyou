import { PricingTabs } from "@/components/admin/PricingTabs";
import { PriceAnalysis } from "@/components/admin/PriceAnalysis";

export const dynamic = "force-dynamic";

export default function PriceAnalysisPage() {
  return (
    <div>
      <PricingTabs />
      <PriceAnalysis />
    </div>
  );
}
