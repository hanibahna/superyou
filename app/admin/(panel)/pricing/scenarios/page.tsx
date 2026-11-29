import { PricingTabs } from "@/components/admin/PricingTabs";
import { ScenarioManager } from "@/components/admin/ScenarioManager";
import { currentAdmin } from "@/lib/admin-auth";
import { diff, ensureStarted, livePack, summary } from "@/lib/pricing-scenarios";

export const dynamic = "force-dynamic";

export default async function PricingScenariosPage() {
  const s = await ensureStarted((await currentAdmin())?.name ?? "Admin");
  const live = await livePack();
  const active = s.items.find((x) => x.id === s.active);
  const view = {
    active: s.active,
    unsaved: active ? diff(active.pack, live, 12) : [],
    items: s.items.map((x) => ({ id: x.id, name: x.name, note: x.note, updatedAt: x.updatedAt, summary: summary(x.id === s.active ? live : x.pack), changes: x.id === s.active ? [] : diff(live, x.pack, 40), pack: x.pack })),
    history: s.history.map((h, i) => ({ i, at: h.at, by: h.by, from: s.items.find((x) => x.id === h.from)?.name ?? "—", to: s.items.find((x) => x.id === h.to)?.name ?? "—" })),
  };
  return (
    <div>
      <PricingTabs />
      <ScenarioManager initial={view} />
    </div>
  );
}
