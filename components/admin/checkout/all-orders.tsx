"use client";

import Link from "next/link";
import { useState } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { LinkPending } from "@/components/admin/link-pending";
import { RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton } from "@/components/admin/orders/side-panel";
import { CHECKOUT_SITUATIONS, checkoutBuyerName, checkoutItemsText, checkoutSituation, matchesCheckoutOrder, matchesCheckoutQuotation, matchesMercadoPagoReview, mercadoPagoReviewName, mercadoPagoReviewOpen, mercadoPagoReviewVerb, orderPanelId, quotePanelId, reviewPanelId, type CheckoutQuotation } from "@/lib/admin/checkout-inbox";
import { checkoutDate, checkoutMoney } from "@/lib/admin/checkout-presentation";
import type { AdminCheckoutRow, MercadoPagoReview } from "@/services/checkout-manual-admin";
import { CheckoutOrderPanel } from "./order-card";
import { MercadoPagoReviewPanel } from "./mercadopago-review-card";
import { CheckoutQuotationPanel } from "./quotation-card";

export type AllOrdersView = "orders" | "payments" | "quotes" | "mercadopago";
const kinds: [AllOrdersView, string][] = [["orders", "Pedidos"], ["quotes", "Cotizaciones de envío"], ["mercadopago", "Pagos a revisar"]];
const emptyText: Record<AllOrdersView, string> = { orders: "No hay pedidos en esta página", payments: "No hay transferencias para revisar", quotes: "No hay cotizaciones", mercadopago: "No hay pagos para revisar" };
const chipLink = adminUi.chip + " aria-[current=page]:border-sf-olive aria-[current=page]:bg-sf-olive-soft aria-[current=page]:text-sf-deep";

type Row = { key: string; panel: string; name: string; context: string; amount: string; detail: string; tone?: "warning" | "danger" };
const situationTone: Partial<Record<string, Row["tone"]>> = { "Pago para revisar": "warning", "Revisar estado": "danger", Reembolsado: "danger" };

function orderRow(order: AdminCheckoutRow): Row {
  const situation = checkoutSituation(order), partial = order.refund && !order.refund.full_refund;
  return { key: order.order_id, panel: orderPanelId(order.order_id), name: checkoutBuyerName(order), context: `${checkoutItemsText(order.items)}, ${checkoutDate(order.created_at)}`, amount: checkoutMoney(order.result.total), detail: partial ? "Reembolso parcial" : situation, tone: partial ? "warning" : situationTone[situation] };
}
function quoteRow(quote: CheckoutQuotation): Row {
  const requested = quote.status === "requested";
  return { key: quote.id, panel: quotePanelId(quote.id), name: quote.request.customer.fullName, context: `${checkoutItemsText(quote.items)}, a ${quote.request.shipping.city}`, amount: requested ? "" : checkoutMoney(quote.quoted_total), detail: requested ? "Por cotizar" : quote.accepted_order_id ? "Aceptada" : "Falta que acepte", tone: requested ? "warning" : undefined };
}
function reviewRow(review: MercadoPagoReview): Row {
  return { key: review.provider_payment_id, panel: reviewPanelId(review.provider_payment_id), name: mercadoPagoReviewName(review), context: `${review.reason ?? "Pago no coincidente."} ${checkoutDate(review.created_at)}`, amount: review.amount ? checkoutMoney(review.amount) : "Sin importe", detail: mercadoPagoReviewVerb(review), tone: mercadoPagoReviewOpen(review) ? "danger" : undefined };
}

type Props = { view: AllOrdersView; orders: AdminCheckoutRow[]; quotes: CheckoutQuotation[]; reviews: MercadoPagoReview[]; page: number; now: string };

/** Every order, quotation and charge. The search and the states narrow what was read, without asking the server again. */
export function AllOrders({ view, orders, quotes, reviews, page, now }: Props) {
  const [query, setQuery] = useState("");
  const [situation, setSituation] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const paged = view === "orders" || view === "payments";
  const rows = view === "quotes" ? quotes.filter(quote => matchesCheckoutQuotation(quote, query)).map(quoteRow)
    : view === "mercadopago" ? reviews.filter(review => matchesMercadoPagoReview(review, query)).map(reviewRow)
    : orders.filter(order => (!situation || checkoutSituation(order) === situation) && matchesCheckoutOrder(order, query)).map(orderRow);
  const narrowed = Boolean(query.trim() || situation);
  const hasNext = paged && orders.length === 100;
  return <>
    <div className="mt-5 flex gap-2.5">
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="Buscar por cliente, teléfono, producto o número" placeholder="Cliente, teléfono, producto o número" className={adminUi.field} />
      {view === "orders" ? <button type="button" aria-expanded={showFilters} onClick={() => setShowFilters(open => !open)} className={adminUi.secondary}>Filtros</button> : null}
    </div>
    <nav aria-label="Qué ver" className="mt-3 flex flex-wrap gap-2">{kinds.map(([key, label]) => <Link key={key} href={`/admin/checkout?view=${key}`} aria-current={key === view ? "page" : undefined} className={chipLink}>{label}<LinkPending /></Link>)}</nav>
    {view === "orders" && showFilters ? <div role="group" aria-label="Estado" className="mt-3 flex flex-wrap gap-2">{CHECKOUT_SITUATIONS.map(item => <button key={item} type="button" aria-pressed={situation === item} onClick={() => setSituation(current => current === item ? "" : item)} className={adminUi.chip}>{item}</button>)}</div> : null}
    {view === "orders" && situation && !showFilters ? <p className="mt-3"><button type="button" aria-label={`Quitar filtro ${situation}`} onClick={() => setSituation("")} aria-pressed className={adminUi.chip}>{situation} <span aria-hidden="true">×</span></button></p> : null}
    {view === "payments" ? <p className="mt-3"><Link href="/admin/checkout?view=orders" aria-label="Quitar filtro Pago para revisar" aria-current="page" className={chipLink}>Pago para revisar <span aria-hidden="true">×</span></Link></p> : null}
    {rows.length ? <ul className={adminUi.list + " mt-5"}>{rows.map(row => <li key={row.key} className={rowItem}><PanelButton panel={row.panel} className={rowClass}>
      <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{row.name}</span><span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{row.context}</span></span>
      <RowFigure amount={row.amount} detail={row.detail} tone={row.tone} />
    </PanelButton></li>)}</ul> : <div className={adminUi.empty + " mt-5"}>
      <p className="font-semibold text-sf-heading">{narrowed ? "No encontramos nada con esa búsqueda" : emptyText[view]}</p>
      {narrowed ? <>{page > 0 || hasNext ? <p className="mt-1">Buscamos sólo en esta página.</p> : null}<button type="button" onClick={() => { setQuery(""); setSituation(""); }} className={adminUi.link}>Ver todos</button></> : null}
    </div>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sf-muted">{paged ? `Página ${page + 1}, ${rows.length} de hasta 100` : `${rows.length}, hasta los 100 más recientes`}</p>
      {paged ? <div className="flex gap-2.5">
        {page > 0 ? <Link className={adminUi.secondary} href={`/admin/checkout?view=${view}&page=${page - 1}`} prefetch={false}>Anterior</Link> : null}
        {hasNext ? <Link className={adminUi.secondary} href={`/admin/checkout?view=${view}&page=${page + 1}`} prefetch={false}>Siguiente</Link> : null}
      </div> : null}
    </div>
    {orders.map(order => <CheckoutOrderPanel key={order.order_id} order={order} now={now} />)}
    {quotes.map(quote => <CheckoutQuotationPanel key={quote.id} quote={quote} now={now} />)}
    {reviews.map(review => <MercadoPagoReviewPanel key={review.provider_payment_id} review={review} />)}
  </>;
}
