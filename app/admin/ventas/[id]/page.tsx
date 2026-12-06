import { HistoricalDetail } from "@/components/admin/commercial-history-ui";
import { adminMoney } from "@/lib/admin/money";
import { getHistoricalCommercialRecord } from "@/services/commercial-history";
import Link from "next/link";
import {safeHistoryReturnPath} from "@/lib/admin/history-navigation";
import {displayDate,paymentLabels} from "@/components/admin/commercial-history-ui";
import { notFound } from "next/navigation";

import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { StoreSalePaymentForm } from "@/components/admin/sales/store-sale-payment-form";
import { requireAdminSession } from "@/lib/admin-session";
import { getStoreSaleDisplayName } from "@/lib/store-sales";
import { getStoreSaleById } from "@/services/store-sales";

const dateFormatter = new Intl.DateTimeFormat("es-AR", { timeZone:"America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
const methodLabels: Record<string, string> = {
  debit: "Débito", credit: "Crédito", qr: "QR", cash: "Efectivo", transfer: "Transferencia", card: "Tarjeta", other: "Otro", mercadopago: "Mercado Pago" };
const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface";
const statusTone: Record<string, string> = { paid: "bg-sf-olive-soft text-sf-deep", partial: "bg-sf-warning-soft text-sf-warning", pending: "bg-sf-warning-soft text-sf-warning" };

export default async function StoreSaleDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?:Promise<{returnTo?:string}> }) {
  await requireAdminSession();
  const { id } = await params;
  const returnTo=safeHistoryReturnPath((await searchParams)?.returnTo,"sales");
  const historical = await getHistoricalCommercialRecord("sales",id);
  if(historical.sale) return <HistoricalDetail sale={historical.sale} returnTo={returnTo}/>;
  const sale = await getStoreSaleById(id);
  if (!sale) notFound();

  const customerName = typeof sale.metadata?.customer_name === "string" ? sale.metadata.customer_name : "Sin cliente informado";
  const canAddPayment = sale.payment_status === "pending" || sale.payment_status === "partial";
  const paidWithoutInventory =
    sale.payment_status === "paid" && !sale.inventory_movements?.length;
  const displayName = getStoreSaleDisplayName(
    sale.order_number,
    sale.order_items,
  );

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Link href={returnTo} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a ventas</Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-semibold tracking-tight">{displayName}</h1>
            <p className="mt-1 text-sm text-sf-muted">{sale.order_number?<>Venta {sale.order_number} · </>:null}{customerName} · {sale.store_sale_date?`Venta del ${displayDate(sale.store_sale_date)}`:dateFormatter.format(new Date(sale.created_at))}</p>
            {sale.store_sale_date?<p className="mt-1 text-xs text-sf-muted">Cargada el {dateFormatter.format(new Date(sale.created_at))}. {sale.metadata?.store_sale_backdated===true?"El costo histórico no se reconstruyó; el cobro y el movimiento conservan su fecha de registro.":""}</p>:null}
          </div>
          <span className={"rounded-full px-3 py-1 text-sm font-semibold "+(statusTone[sale.payment_status]??"bg-sf-canvas text-sf-muted")}>{paymentLabels[sale.payment_status] ?? sale.payment_status}</span>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <section className={panel+" p-5"}><h2 className="text-sm text-sf-muted">Total</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(Number(sale.total))}</p></section>
          <section className={panel+" p-5"}><h2 className="text-sm text-sf-muted">Pagado</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(sale.totalPaid)}</p></section>
          <section className={"min-w-0 rounded-2xl p-5 "+(sale.remainingAmount>0?"bg-sf-deep text-sf-on-deep":"border border-sf-border/80 bg-sf-surface")}><h2 className={"text-sm "+(sale.remainingAmount>0?"text-sf-on-deep-muted":"text-sf-muted")}>Saldo</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(sale.remainingAmount)}</p></section>
        </div>
        {sale.payment_status === "partial" ? <p className="mt-3 text-sm font-semibold text-sf-warning">Pago parcial: el stock no fue descontado ni reservado.</p> : null}
        {paidWithoutInventory ? <p role="alert" className="mt-3 text-sm font-semibold text-sf-danger">El pago esta completo, pero el stock no fue descontado. La venta requiere revision manual.</p> : null}

        <h2 className="mt-8 text-lg font-semibold">Productos</h2>
        <section aria-label="Productos de la venta" className={panel+" mt-3 overflow-hidden"}>
          <div className="hidden gap-3 border-b border-sf-border/70 px-4 py-2.5 text-xs font-semibold text-sf-muted sm:grid sm:grid-cols-[minmax(0,1fr)_5rem_8rem_9rem]">
            <span>Producto</span><span>Cant.</span><span>Precio</span><span className="text-right">Subtotal</span>
          </div>
          {sale.order_items.map((item) => (
            <div key={item.id} className="grid min-w-0 grid-cols-1 gap-1 border-t border-sf-border/70 px-4 py-3.5 text-sm first:border-t-0 sm:grid-cols-[minmax(0,1fr)_5rem_8rem_9rem] sm:items-center sm:gap-3 sm:[&:nth-child(2)]:border-t-0">
              <span className="min-w-0 break-words font-semibold">{item.product_name}<span className="mt-0.5 block text-xs font-normal text-sf-muted">Costo unitario al vender: {item.unit_cost_snapshot == null ? "Sin costo registrado" : adminMoney(Number(item.unit_cost_snapshot))}</span></span>
              <span><span className="text-sf-muted sm:sr-only">Cantidad: </span>{item.quantity}</span>
              <span><span className="text-sf-muted sm:sr-only">Precio: </span>{adminMoney(Number(item.unit_price))}</span>
              <strong className="sm:text-right"><span className="font-normal text-sf-muted sm:sr-only">Subtotal: </span>{adminMoney(Number(item.subtotal))}</strong>
            </div>
          ))}
        </section>
        <p className="mt-2 text-xs text-sf-muted">Subtotal de lista: {adminMoney(Number(sale.subtotal))} · Descuento: {adminMoney(Number(sale.discount))}</p>
        {sale.order_items.some(item => item.combo_price_snapshot) ? <p className="mt-1 text-xs text-sf-muted">Los importes de cada componente son partes del precio especial del combo, no sus precios individuales. El descuento del medio de pago ya está aplicado una vez.</p> : null}

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section>
            <h2 className="text-lg font-semibold">Pagos</h2>
            <div className={panel+" mt-3 p-4"}>
              {sale.order_payments.length ? (
                <ul>
                  {sale.order_payments.map((payment) => (
                    <li key={payment.id} className="flex flex-wrap justify-between gap-3 border-t border-sf-border/70 py-2.5 text-sm first:border-t-0 first:pt-0">
                      <span><strong>{methodLabels[payment.store_payment_method ?? payment.method] ?? payment.method}</strong> <span className="text-sf-muted">· {paymentLabels[payment.status] ?? payment.status}</span></span>
                      <strong>{adminMoney(Number(payment.amount))}</strong>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-sf-muted">Todavía no hay pagos registrados.</p>}
              {canAddPayment ? <StoreSalePaymentForm orderId={sale.id} remainingAmount={sale.remainingAmount} paymentSequence={sale.order_payments.length + 1} /> : <p className={`mt-3 text-sm font-semibold ${paidWithoutInventory ? "text-sf-danger" : "text-sf-olive"}`}>Venta pagada. Los pagos quedan en modo consulta.</p>}
            </div>
          </section>
          <section>
            <h2 className="text-lg font-semibold">Movimientos de inventario</h2>
            <div className={panel+" mt-3 p-4"}>
              {sale.inventory_movements?.length ? (
                <ul>
                  {sale.inventory_movements.map((movement) => (
                    <li key={movement.id} className="border-t border-sf-border/70 py-2.5 text-sm first:border-t-0 first:pt-0">Cantidad {movement.quantity} <span className="text-sf-muted">· Stock {movement.previous_stock} → {movement.new_stock}</span></li>
                  ))}
                </ul>
              ) : <p className="text-sm text-sf-muted">Sin movimientos. El stock solo se actualiza al completar el pago.</p>}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
