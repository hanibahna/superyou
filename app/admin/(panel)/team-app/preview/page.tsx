import Link from "next/link";
import { PhonePreview } from "@/components/admin/PhonePreview";

export const dynamic = "force-dynamic";

export default function PhonePreviewPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">iPhone preview</h1>
        <p className="text-sm text-muted">The shop in an iPhone Pro Max frame, to review on a computer. <Link className="underline" href="/admin/team-app/">Back to Test the app</Link></p>
      </div>
      <PhonePreview />
    </div>
  );
}
