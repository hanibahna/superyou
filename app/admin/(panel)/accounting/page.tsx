import { requireAdmin } from "@/lib/admin-auth";
import { AccountingView } from "@/components/admin/AccountingView";

export const metadata = { title: "Accounting" };

// Books on the Lebanese chart of accounts, fed automatically by orders, plus what-if simulations.
export default async function AccountingPage() {
  await requireAdmin("settings");
  return <AccountingView />;
}
