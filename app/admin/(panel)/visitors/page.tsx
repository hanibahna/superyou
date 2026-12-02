import { requireAdmin } from "@/lib/admin-auth";
import { VisitorsView } from "@/components/admin/VisitorsView";

export default async function VisitorsPage() {
  await requireAdmin("sales");
  return (
    <div>
      <h1 className="text-2xl font-semibold">Visitors</h1>
      <p className="text-sm text-muted">Who is on the shop right now, and how many people visit each day. Anonymous: a name shows only for shoppers who gave it in the website chat. Staff signed in to the admin and search-engine robots aren&apos;t counted.</p>
      <VisitorsView />
    </div>
  );
}
