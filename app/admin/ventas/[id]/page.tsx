import Link from "next/link";
import { notFound } from "next/navigation";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { dangerNote, Facts } from "@/components/admin/orders/list-parts";
import { costHint, HistoricalSale, SaleAmount, saleDay, saleMoment, SaleScreen } from "@/components/admin/sales/sale-detail";
import { StoreSalePaymentForm } from "@/components/admin/sales/store-sale-payment-form";
import { requireAdminSession } from "@/lib/admin-session";
import { safeHistoryReturnPath } from "@/lib/admin/history-navigation";
import { adminMoney } from "@/lib/admin/money";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { getStoreSaleDisplayName } from "@/lib/store-sales";
import { getHistoricalCommercialRecord } from "@/services/commercial-history";
import { getStoreSaleById } from "@/services/store-sales";

export default async function StoreSaleDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ returnTo?: string }> }) {
  await requireAdminSession();
  const { id } = await params;
  const returnTo = (await searchParams)?.returnTo;
  const historical = await getHistoricalCommercialRecord("sales", id);
  if (historical.sale) return <HistoricalSale sale={historical.sale} returnTo={returnTo} />;
  const sale = await getStoreSaleById(id);
  if (!sale) notFound();

  const customer = typeof sale.metadata?.customer_name === "string" && sale.metadata.customer_name.trim() || "Sin cliente";
  const owes = sale.payment_status === "pending" || sale.payment_status === "partial";
  const movements = sale.inventory_movements ?? [];
  const paidWithoutInventory = sale.payment_status === "paid" && !movements.length;
  const total = Number(sale.total), discount = Number(sale.discount);
  const costs = sale.order_items.map(item => item.unit_cost_snapshot == null ? null : Number(item.unit_cost_snapshot));
  const units = movements.reduce((sum, movement) => sum + Math.abs(movement.quantity), 0);
  const movedName = (movement: (typeof movements)[number]) => (sale.order_items.find(item => item.id === movement.order_item_id) ?? sale.order_items.find(item => item.product_id === movement.product_id))?.product_name ?? "Producto";

  return <SaleScreen returnTo={safeHistoryReturnPath(returnTo, "sales")} title={getStoreSaleDisplayName(sale.order_number, sale.order_items)}
    meta={`${customer}, ${saleDay(sale.store_sale_date ?? commercialDate(sale.created_at))}`} note={sale.notes}
    money={owes
      ? <StoreSalePaymentForm orderId={sale.id} total={total} remainingAmount={sale.remainingAmount} paymentSequence={sale.order_payments.length + 1} items={sale.order_items.map(item => `${item.quantity} ${item.product_name}`).join(", ")} />
      : <SaleAmount amount={adminMoney(total)}>{sale.payment_status === "refunded" ? "Reintegrada al cliente" : "Cobrada"}</SaleAmount>}
    alert={paidWithoutInventory ? <p role="alert" className={dangerNote + " mt-5"}>Está pagada pero no se descontó del stock. Revisala a mano. <Link href="/admin/inventario?view=movements" className="underline underline-offset-4">Ver movimientos de stock</Link></p> : null}
    lines={sale.order_items.map(item => ({ id: item.id, name: item.product_name, quantity: item.quantity, unitPrice: Number(item.unit_price), subtotal: Number(item.subtotal) }))}
    linesNote={sale.order_items.some(item => item.combo_price_snapshot) ? "Cada importe es una parte del precio del combo, con el descuento ya aplicado." : null} total={total}
    payments={sale.order_payments.map(payment => ({ id: payment.id, method: payment.store_payment_method ?? payment.method, status: payment.status, amount: Number(payment.amount), detail: payment.paid_at ? saleMoment(payment.paid_at) : null }))}
    noPayments="Todavía no hay pagos.">
    <More title="Precio de lista y descuento" hint={discount > 0 ? "descuento de " + adminMoney(discount) : "sin descuento"}><Facts rows={[["Precio de lista", adminMoney(Number(sale.subtotal))], ["Descuento", adminMoney(discount)], ["Total", adminMoney(total)]]} /></More>
    <More title="Costo al vender" hint={costHint(costs, sale.order_items.map(item => item.quantity))}><Facts rows={sale.order_items.map((item, index) => [item.product_name, costs[index] === null ? "Sin costo registrado" : adminMoney(costs[index]) + " c/u"])} /></More>
    <More title="Stock" hint={movements.length ? units === 1 ? "se descontó 1 unidad" : `se descontaron ${units} unidades` : "sin descontar"}>{movements.length
      ? <ul>{movements.map(movement => <li key={movement.id} className="flex justify-between gap-4 border-b border-sf-border/70 py-2.5"><span className="min-w-0 text-sf-muted wrap-anywhere">{movedName(movement)}</span><span className="shrink-0 tabular-nums">{Math.abs(movement.quantity)} menos: de {movement.previous_stock} a {movement.new_stock}</span></li>)}</ul>
      : <p className="text-sf-muted">{owes ? "Se descuenta solo al completar el pago." : "Esta venta no tiene movimientos de stock."}</p>}</More>
    <More title="Número y fecha" hint={sale.order_number} className="border-b"><Facts rows={[["Número", sale.order_number], sale.store_sale_date ? ["Fecha de la venta", saleDay(sale.store_sale_date)] : null, ["Cargada", saleMoment(sale.created_at)]]} />
      {sale.metadata?.store_sale_backdated === true ? <p className="mt-2 text-[.9375rem] text-sf-muted">El cobro y el stock quedaron con la fecha de carga.</p> : null}</More>
    {owes ? null : <Link href="/admin/ventas/nueva" className={adminUi.secondary + " mt-6"}>Nueva venta</Link>}
  </SaleScreen>;
}
