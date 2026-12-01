import { requireAdmin } from "@/lib/admin-auth";
import { PurchaseSimulator } from "@/components/admin/PurchaseSimulator";

export const metadata = { title: "Purchase simulator" };

// Simulated purchases under every pricing scenario, side by side, without switching anything live.
export default async function SimulatorPage() {
  await requireAdmin("settings");
  return <PurchaseSimulator />;
}
