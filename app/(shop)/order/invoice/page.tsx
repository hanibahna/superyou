import { notFound } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { MARKET } from "@/lib/market-mode";
import { getOrder } from "@/lib/orders";
import { BUSINESS, BUSINESS_ADDRESS } from "@/lib/business";

export const metadata = { title: "Invoice", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
const m = (n: number) => `$${n.toFixed(2)}`;

// One invoice per seller of an order (marketplace copy). Items sold by other sellers are invoiced in the
// seller's name, issued by SuperYou on their behalf (see the conditions of sale).
export default async function Invoice({ searchParams }: { searchParams: Promise<{ id?: string; t?: string; s?: string }> }) {
  if (!MARKET) notFound();
  const sp = await searchParams;
  const o = await getOrder(sp.id ?? "");
  const t = sp.t ?? "";
  if (!o || t.length !== o.accessToken.length || !timingSafeEqual(Buffer.from(t), Buffer.from(o.accessToken))) notFound();
  const mk = await import("@/lib/market");
  const sid = sp.s ?? mk.SELF;
  const seller = sid === mk.SELF ? null : await mk.getSeller(sid);
  const lines = o.lines.filter((l) => mk.splitCartId(l.productId).sellerId === sid);
  if (!lines.length) notFound();
  const sub = +lines.reduce((a, l) => a + l.lineTotal, 0).toFixed(2);
  const self = sid === mk.SELF;
  const delivery = self ? o.delivery : 0; // the delivery fee is SuperYou's service, on SuperYou's invoice
  if (self && !o.lines.some((l) => mk.splitCartId(l.productId).sellerId === mk.SELF)) notFound();
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 text-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xl font-black tracking-[0.2em]">INVOICE</p>
          <p className="mt-1 font-semibold">{self ? BUSINESS.legalName : seller?.profile?.legalName || seller?.name}</p>
          {!self && <p className="text-muted">{seller?.pickup || seller?.area}{seller?.profile?.vat ? ` · VAT ${seller.profile.vat}` : ""}</p>}
          {!self && <p className="mt-1 text-xs text-muted">Issued by {BUSINESS.legalName}, {BUSINESS_ADDRESS}, on behalf of the seller.</p>}
          {self && <p className="text-muted">{BUSINESS_ADDRESS}</p>}
        </div>
        <div className="text-right"><p>No. {o.id}{self ? "" : `-${sid.slice(0, 12)}`}</p><p className="text-muted">{new Date(o.createdAt).toLocaleDateString("en-GB")}</p></div>
      </div>
      <p className="mt-6"><b>Bill to:</b> {o.customer.firstName} {o.customer.lastName} · {o.customer.city}, {o.customer.zone}</p>
      <table className="mt-4 w-full">
        <thead className="border-b border-ink text-left text-xs uppercase"><tr><th className="py-1">Item</th><th className="text-right">Qty</th><th className="text-right">Unit</th><th className="text-right">Total</th></tr></thead>
        <tbody className="divide-y divide-line">{lines.map((l, i) => <tr key={i}><td className="py-1.5">{l.brand} {l.name}</td><td className="text-right">{l.qty}</td><td className="text-right">{m(l.unitPrice)}</td><td className="text-right">{m(l.lineTotal)}</td></tr>)}</tbody>
      </table>
      <dl className="mt-4 ml-auto w-56 space-y-1">
        <div className="flex justify-between"><dt>Items</dt><dd>{m(sub)}</dd></div>
        {self && <div className="flex justify-between"><dt>Delivery</dt><dd>{m(delivery)}</dd></div>}
        <div className="flex justify-between border-t border-ink pt-1 font-bold"><dt>Total (USD)</dt><dd>{m(sub + delivery)}</dd></div>
      </dl>
      <p className="mt-8 text-xs text-muted">Discounts on the order, if any, appear on SuperYou&apos;s receipt. Prices include VAT where applicable. Payment received by SuperYou {o.paymentMethod === "cod" ? "on delivery" : "online"} on the seller&apos;s behalf.</p>
      <p className="mt-6 text-center text-xs text-muted print:hidden">Print or save as PDF (Ctrl/⌘ + P).</p>
    </main>
  );
}
