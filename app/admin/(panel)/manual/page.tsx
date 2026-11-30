import { ManualView } from "@/components/admin/ManualView";
import { manualMd, manualUpdated } from "@/content/admin-manual";
import { parseManual } from "@/lib/manual";

export const metadata = { title: "Manual" };

export default function ManualPage() {
  return <ManualView sections={parseManual(manualMd)} updated={manualUpdated} />;
}
