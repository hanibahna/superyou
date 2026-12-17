import { fullName } from "@/lib/data/catalog";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderActions } from "@/components/admin/OrderActions";
import { ShipmentTimeline } from "@/components/ShipmentTimeline";
import { OrderStatusControl } from "@/components/admin/OrderStatusControl";
import { requireAdmin } from "@/lib/admin-auth";
import { money } from "@/lib/format";
import { getOps } from "@/lib/ops-store";
import { getOrder, ORDER_STATUSES, orderValue, refunded, statusLabels } from "@/lib/orders";
import { refundProvider } from "@/lib/payments";
import { normPhone } from "@/lib/wa";
import { buildSheet, getSheet, ORDERS_INBOX } from "@/lib/order-internal";
import { FulfilAdmin } from "@/components/admin/FulfilAdmin";
import { MARKET } from "@/lib/market-mode";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Beirut" });

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("orders");
  const id0 = (await params).id;
  const [o, ops, internal] = await Promise.all([getOrder(id0), getOps(), getSheet(id0)]);
  if (!o) notFound();
  // Orders placed before the sheet existed: worked out now (not emailed).
  if (!internal.sheet) internal.sheet = await buildSheet(o).catch(() => null);
  const mk = MARKET ? await import("@/lib/market") : null;
  const subs = mk ? await mk.subsOfOrder(o.id) : [];
  const sellerNames = new Map(mk ? [...(await mk.sellers()).values()].map((x) => [x.id, x.name] as const) : []);
  const c = o.customer;
  const back = refunded(o);
  const max = +(orderValue(o) - back).toFixed(2);
  return (
    <div>
      <Link href="/admin/orders/" className="text-sm text-muted hover:underline">← Orders</Link>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Order {o.id}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/admin/orders/${o.id}/invoice/`} target="_blank" className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold">Invoice ↗</a>
          <OrderStatusControl id={o.id} status={o.status} options={ORDER_STATUSES.map((s) => ({ value: s, label: statusLabels[s] }))} />
        </div>
      </div>
      <p className="text-sm text-muted">{when(o.createdAt)} · {statusLabels[o.status]}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {subs.length > 0 && (
            <section className="rounded-xl bg-white p-5 shadow-sm">
              <div className="flex items-baseline justify-between"><h2 className="font-semibold">Seller parcels</h2><Link href="/admin/market/" className="text-xs underline">Marketplace</Link></div>
              <ul className="mt-2 divide-y divide-line text-sm">
                {subs.map((s) => (
                  <li key={s.id} className="py-2">
                    <p><b>{s.id}</b> · {sellerNames.get(s.sellerId) ?? s.sellerId} · <span className="text-muted">{s.status}</span></p>
                    <p className="text-xs text-muted">{s.lines.map((l) => `${l.qty}× ${l.brand} ${l.name}`).join(" · ")}</p>
                    <p className="text-xs">Sale {money(s.gross)} · commission {money(s.commission)} · fee {money(s.fee)} · seller gets {money(s.net)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {internal.sheet && (
            <section className="rounded-xl border-2 border-ink bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">Cost, supplier and profit <span className="text-xs font-normal text-muted">(staff only)</span></h2>
                <span className="text-xs text-muted">Email to {ORDERS_INBOX}: {internal.mail ?? "—"}</span>
              </div>
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-xs uppercase text-muted"><tr><th className="py-1">Item</th><th>Supplier</th><th>Sell</th><th>Cost</th><th>Margin</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {internal.sheet.lines.map((l, i) => (
                    <tr key={i}><td className="py-1.5">{l.qty} × {l.brand} {l.name}</td><td>{l.supplier}</td><td>{money(l.unitPrice)}</td><td>{money(l.unitCost)}{l.costEstimated ? " (est.)" : ""}</td><td>{l.margin}%</td></tr>
                  ))}
                </tbody>
              </table>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                <div><dt className="text-xs text-muted">Revenue</dt><dd className="font-semibold">{money(internal.sheet.revenue)}</dd></div>
                <div><dt className="text-xs text-muted">Product cost</dt><dd>{money(internal.sheet.cost - internal.sheet.courierCost)}</dd></div>
                <div><dt className="text-xs text-muted">Delivery</dt><dd>{internal.sheet.deliveryPaidBy === "client" ? `Client paid ${money(internal.sheet.deliveryCharged)}` : "Free for client"} · courier {money(internal.sheet.courierCost)} paid by us</dd></div>
                <div><dt className="text-xs text-muted">Profit</dt><dd className={`font-bold ${internal.sheet.profit < 0 ? "text-sale" : "text-[#046c4e]"}`}>{money(internal.sheet.profit)} ({internal.sheet.marginPct}%)</dd></div>
              </dl>
              {internal.sheet.estimated && <p className="mt-2 text-xs text-muted">Some costs are estimates (no supplier price on file; assumed margin from Price match settings).</p>}
            </section>
          )}
          <section className="rounded-xl bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold">Items</h2>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {o.lines.map((l) => (
                  <tr key={l.productId + (l.gift ? "g" : "")}>
                    <td className="py-2"><Link href={`/admin/products/${l.productId}/`} className="hover:underline">{l.brand} {l.name}</Link></td>
                    <td className="py-2 text-muted">{l.qty} × {money(l.unitPrice)}</td>
                    <td className="py-2 text-right">{money(l.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(o.subtotal)}</dd></div>
              {o.discounts?.map((d) => <div key={d.name} className="flex justify-between text-brand-700"><dt>{d.name}{d.code ? ` (${d.code})` : ""}</dt><dd>−{money(d.amount)}</dd></div>)}
              {o.referral && <p className="text-xs text-muted">Referral code {o.referral}</p>}
              <div className="flex justify-between"><dt>Delivery</dt><dd>{o.delivery ? money(o.delivery) : "Free"}</dd></div>
              {o.giftCard && <div className="flex justify-between text-brand-700"><dt>Gift card {o.giftCard.code}</dt><dd>−{money(o.giftCard.amount)}</dd></div>}
              <div className="flex justify-between text-base font-semibold"><dt>{o.paymentMethod === "cod" ? "To collect" : "Paid"}</dt><dd>{money(o.total)}</dd></div>
              {back > 0 && <div className="flex justify-between text-sale"><dt>Refunded</dt><dd>−{money(back)}</dd></div>}
            </dl>
          </section>

          <OrderActions
            id={o.id}
            couriers={ops.couriers.map((x) => ({ id: x.id, name: x.name }))}
            shipment={o.shipment}
            lines={o.lines.map((l) => ({ productId: l.productId, name: `${fullName(l.brand, l.name)}`, qty: l.qty }))}
            maxRefund={max}
            hasGiftCard={!!o.giftCard}
            paymentMethod={o.paymentMethod}
            cardGateway={refundProvider(o)?.id}
          />

          {!!o.refunds?.length && (
            <section className="rounded-xl bg-white p-5 text-sm shadow-sm">
              <h2 className="mb-2 font-semibold">Refunds</h2>
              <ul className="divide-y divide-line">
                {o.refunds.map((r) => (
                  <li key={r.id} className="py-2">
                    <div className="flex justify-between"><span>{when(r.at)} · {r.method === "giftcard" ? "store credit / gift card" : r.method}</span><b className="text-sale">−{money(r.amount)}</b></div>
                    {r.gateway && <p className="text-xs text-brand-700">Sent to card via {r.gateway.provider} · {r.gateway.status} · ref {r.gateway.ref}</p>}
                    <p className="text-muted">{r.reason || "No reason given"} · by {r.by}{r.restocked.length ? ` · ${r.restocked.reduce((s, x) => s + x.qty, 0)} item(s) back in stock` : ""}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section className="space-y-4">
          <div className="rounded-xl bg-white p-5 text-sm shadow-sm">
            <h2 className="mb-2 font-semibold">Customer</h2>
            <p>{c.firstName} {c.lastName}</p>
            <p><a href={`tel:${c.phone}`} className="text-brand-700">{c.phone}</a> · <a href={`https://wa.me/${normPhone(c.whatsapp || c.phone)}`} target="_blank" className="text-brand-700">WhatsApp</a>{c.whatsapp ? <span className="text-muted"> ({c.whatsapp})</span> : null}</p>
            {c.email && <p>{c.email}</p>}
            <h3 className="mt-3 font-semibold">Delivery</h3>
            <p>{c.address}</p>
            <p>{c.city}, {c.zone}</p>
            {c.lat && c.lng && (
              <p className="mt-1 flex flex-wrap gap-3">
                <a href={`https://www.google.com/maps?q=${c.lat},${c.lng}`} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">📍 Open pin in Google Maps</a>
                <a href={`https://wa.me/?text=${encodeURIComponent(`Order ${o.id} · ${c.firstName} ${c.lastName} · ${c.phone}\n${c.address}, ${c.city}\nhttps://www.google.com/maps?q=${c.lat},${c.lng}`)}`} target="_blank" rel="noreferrer" className="text-brand-700 underline">Send to driver on WhatsApp</a>
              </p>
            )}
            {c.notes && <p className="mt-2 rounded bg-amber-50 p-2">Note: {c.notes}</p>}
          </div>
          <FulfilAdmin id={o.id} fulfil={o.fulfil} links={{ s: (await import("@/lib/fulfil")).linkFor(o.id, "s"), c: (await import("@/lib/fulfil")).linkFor(o.id, "c") }} />
          <div className="rounded-xl bg-white p-5 text-sm shadow-sm">
            <h2 className="mb-2 font-semibold">Payment</h2>
            <p className="uppercase">{o.paymentMethod}{o.paymentProvider ? ` · ${o.paymentProvider}` : ""}</p>
            {o.paymentRef && <p className="break-all font-mono text-xs text-muted">{o.paymentRef}</p>}
          </div>
          {o.shipment && (
            <div className="rounded-xl bg-white p-5 text-sm shadow-sm">
              <h2 className="mb-2 font-semibold">Shipping</h2>
              <p>{o.shipment.courierName}{o.shipment.tracking ? ` · ${o.shipment.tracking}` : ""}</p>
              {o.shipment.link && <a href={o.shipment.link} target="_blank" className="text-brand-700 underline">Track parcel ↗</a>}
              <p className="text-xs text-muted">Shipped {when(o.shipment.shippedAt)} by {o.shipment.by}</p>
              {o.shipment.error && <p className="mt-1 text-xs text-sale">Tracking: {o.shipment.error}</p>}
              <ShipmentTimeline status={o.shipment.status} events={o.shipment.events} checkedAt={o.shipment.checkedAt} refreshUrl={o.shipment.tracking ? `/api/admin/orders/${encodeURIComponent(o.id)}/track/` : undefined} />
            </div>
          )}
          <div className="rounded-xl bg-white p-5 text-sm shadow-sm">
            <h2 className="mb-2 font-semibold">History</h2>
            <ol className="space-y-1.5">
              {(o.history ?? [{ at: o.createdAt, status: o.status, by: "customer" }]).map((h, i) => (
                <li key={i}><b>{statusLabels[h.status]}</b> <span className="text-muted">· {when(h.at)} · {h.by}{h.note ? ` · ${h.note}` : ""}</span></li>
              ))}
            </ol>
            {o.stockTaken && <p className="mt-2 text-xs text-muted">Stock was taken off for this order.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
