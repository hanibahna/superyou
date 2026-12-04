import { XmasEditor } from "@/components/admin/XmasEditor";
import { getXmas, huntStats } from "@/lib/xmas-store";

export const dynamic = "force-dynamic";

export default async function ChristmasAdminPage() {
  const [x, stats] = await Promise.all([getXmas(), huntStats().catch(() => ({ claims: 0, finds: {} as Record<string, number> }))]);
  return <XmasEditor initial={x} stats={stats} />;
}
