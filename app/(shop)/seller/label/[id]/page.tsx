import { notFound } from "next/navigation";
import { barcodeSvg } from "@/lib/barcode";
import { MARKET } from "@/lib/market-mode";
import { getSeller, getSub, subTokenOk } from "@/lib/market";

// Bag label for one seller parcel: no customer name, phone or address (the driver has those).
export const metadata = { title: "SuperYou seller parcel", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SellerLabel({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  if (!MARKET) notFound();
  const { id } = await params;
  const { t } = await searchParams;
  const sub = subTokenOk(decodeURIComponent(id), t ?? "") ? await getSub(decodeURIComponent(id)) : null;
  if (!sub) notFound();
  const seller = await getSeller(sub.sellerId);
  const svg = await barcodeSvg(sub.id, "code128", { height: 12, scale: 2 }).catch(() => "");
  const items = sub.lines.reduce((a, l) => a + l.qty, 0);
  return (
    <main className="mx-auto max-w-md px-4 py-6">
      <div className="rounded-xl border-2 border-ink p-5">
        <p className="text-xl font-black tracking-[0.2em]">SUPERYOU</p>
        <p className="text-xs uppercase tracking-widest text-muted">Marketplace parcel · pick-up</p>
        <h1 className="mt-3 font-mono text-2xl font-bold">{sub.id}</h1>
        {svg && <div className="mt-3" dangerouslySetInnerHTML={{ __html: svg }} />}
        <p className="mt-3 text-sm"><b>From:</b> {seller?.name} · {seller?.pickup || seller?.area}</p>
        <p className="text-sm"><b>Customer order:</b> {sub.orderId} · {items} item{items === 1 ? "" : "s"}</p>
        <ul className="mt-3 border-t border-line pt-2 text-sm">{sub.lines.map((l, i) => <li key={i}>☐ {l.qty}× {l.brand} {l.name}</li>)}</ul>
        <p className="mt-3 text-xs text-muted">Seal the bag. Our driver checks the items against this list at pick-up.</p>
      </div>
      <p className="mt-4 text-center text-xs text-muted print:hidden">Print this page (Ctrl/⌘ + P) and stick it on the bag.</p>
    </main>
  );
}
