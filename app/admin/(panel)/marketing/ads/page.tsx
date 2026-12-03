import { requireAdmin } from "@/lib/admin-auth";
import { AdMaker } from "@/components/admin/AdMaker";

export default async function AdMakerPage() {
  await requireAdmin("marketing");
  return (
    <div>
      <h1 className="text-2xl font-semibold">Ad maker</h1>
      <p className="text-sm text-muted">Instagram and Facebook ads from any product, with its live shop price. Pick a product (best sellers first), a layout and a format, edit the line, then download the PNG and upload it in Ads Manager. No medical claims, no other shop names.</p>
      <AdMaker />
    </div>
  );
}
