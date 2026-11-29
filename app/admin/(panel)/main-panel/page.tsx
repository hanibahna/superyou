import { MainPanelEditor } from "@/components/admin/MainPanelEditor";
import { getLanding, getSettings } from "@/lib/site-store";
import { getGrowth } from "@/lib/growth-store";

export const dynamic = "force-dynamic";

export default async function MainPanelPage() {
  const [landing, s, g] = await Promise.all([getLanding(), getSettings(), getGrowth()]);
  const days = /(\d+\s*[–-]\s*\d+)/.exec(s.delivery.estimate)?.[1]?.replace(/\s/g, "") ?? "1–3";
  return <MainPanelEditor initial={landing} facts={{ delivery: `${days} days`, freeOver: s.delivery.freeThreshold, primeMonthly: g.prime.monthlyPrice, primeYearly: g.prime.yearlyPrice ?? 0, primeFrom: g.prime.freeMin }} />;
}
