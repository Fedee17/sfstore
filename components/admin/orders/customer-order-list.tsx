"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { LinkPending } from "@/components/admin/link-pending";
import { RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { agendaSummary, buildAgenda, daysUntil, ENCARGO_PAYMENT_LABELS, ENCARGO_STATUS_LABELS, keepsMoney, matchesAgenda, missingStock, orderItemsText, shortDay, type AgendaFilters, type AgendaOrder } from "@/lib/admin/customer-order-agenda";
import { adminMoney } from "@/lib/admin/money";
import { CUSTOMER_ORDER_STATUSES, isCustomerOrderEditable } from "@/lib/orders/workflow";

const none: AgendaFilters = { search: "", status: "", paymentStatus: "", date: "" };
const quick: [Partial<AgendaFilters>, string][] = [[{ status: "pending" }, "Por encargar"], [{ status: "ready" }, "Listos para entregar"], [{ paymentStatus: "owed" }, "Falta cobrar"]];
const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";

function OrderRow({ order, today, stock }: { order: AgendaOrder; today: string; stock: Record<string, number> | null }) {
  const open = isCustomerOrderEditable(order.status);
  const late = open && order.estimated_date !== null && daysUntil(order.estimated_date, today) < 0;
  const missing = order.status === "ready" && stock !== null && missingStock(order.order_items, stock).length > 0;
  return <li className={rowItem}><Link href={`/admin/pedidos/${order.id}`} className={rowClass}>
    <span className={"w-12 shrink-0 tabular-nums " + (late ? "font-semibold text-sf-danger" : "text-sf-muted")}>{open ? order.estimated_date ? shortDay(order.estimated_date) : <span className="text-sm">Sin fecha</span> : shortDay(order.created_at)}</span>
    <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{order.customer_name}</span><span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{orderItemsText(order.order_items)}{order.status === "ready" ? null : `, ${ENCARGO_STATUS_LABELS[order.status].toLowerCase()}`}</span>
      {missing ? <span className={adminUi.tag + " mt-1 bg-sf-danger-soft text-sf-danger"}>Falta stock</span> : order.status === "ready" ? <span className={adminUi.tag + " mt-1 bg-sf-success-soft text-sf-success"}>Listo</span> : null}
    </span>
    <LinkPending />
    {keepsMoney(order) ? <RowFigure amount={adminMoney(order.totalPaid)} detail="cobrado, sin devolver" tone="warning" />
      : order.status === "cancelled" ? <RowFigure detail="Cancelado" />
      : open && order.remainingAmount > 0 ? <RowFigure amount={adminMoney(order.remainingAmount)} detail="falta cobrar" />
      : <RowFigure amount={adminMoney(Number(order.total))} detail={order.payment_status === "refunded" ? "reintegrado" : order.remainingAmount > 0 ? "sin cobrar del todo" : "pagado"} />}
  </Link></li>;
}

/** Every promise to a client, by date. It filters what was read, so each key press answers at once. */
export function CustomerOrderList({ orders, stock, today, initial }: { orders: AgendaOrder[]; stock: Record<string, number> | null; today: string; initial: AgendaFilters }) {
  const [filters, setFilters] = useState(initial);
  const [showFilters, setShowFilters] = useState(false);
  const agenda = useMemo(() => buildAgenda(orders, filters, today), [orders, filters, today]);
  const set = (patch: Partial<AgendaFilters>) => setFilters(current => ({ ...current, ...patch }));
  const is = (patch: Partial<AgendaFilters>) => Object.entries(patch).every(([key, value]) => filters[key as keyof AgendaFilters] === value);
  const narrowed = Boolean(filters.search.trim() || filters.status || filters.paymentStatus || filters.date);
  // What is applied stays in sight with the filters closed. The quick chips already show theirs.
  const applied = [
    filters.status && !quick.some(([patch]) => patch.status === filters.status) ? [{ status: "" }, ENCARGO_STATUS_LABELS[filters.status as keyof typeof ENCARGO_STATUS_LABELS]] as const : null,
    filters.paymentStatus && filters.paymentStatus !== "owed" ? [{ paymentStatus: "" }, ENCARGO_PAYMENT_LABELS[filters.paymentStatus]] as const : null,
    filters.date ? [{ date: "" }, `Cargado el ${shortDay(filters.date)}`] as const : null,
  ].filter(item => item !== null);
  const moneyKept = agenda.closed.filter(keepsMoney).length;
  const empty = !agenda.groups.length && !(narrowed && agenda.closed.length);
  return <>
    <div className="mt-5 flex gap-2.5">
      <input type="search" value={filters.search} onChange={event => set({ search: event.target.value })} aria-label="Buscar por cliente, teléfono, producto o número" placeholder="Cliente, teléfono o producto" className={adminUi.field} />
      <button type="button" aria-expanded={showFilters} onClick={() => setShowFilters(open => !open)} className={adminUi.secondary}>Filtros</button>
    </div>
    {showFilters ? <div className="mt-3 grid items-end gap-3.5 sm:grid-cols-3">
      <label className={label}>Estado<select name="status" value={filters.status} onChange={event => set({ status: event.target.value })} className={adminUi.field}><option value="">Todos</option>{CUSTOMER_ORDER_STATUSES.map(status => <option key={status} value={status}>{ENCARGO_STATUS_LABELS[status]}</option>)}</select></label>
      <label className={label}>Pago<select name="paymentStatus" value={filters.paymentStatus} onChange={event => set({ paymentStatus: event.target.value })} className={adminUi.field}><option value="">Todos</option>{Object.entries(ENCARGO_PAYMENT_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <label className={label}>Cargado el día<input type="date" name="date" value={filters.date} onChange={event => set({ date: event.target.value })} className={adminUi.field} /></label>
    </div> : null}
    <div className="mt-3 flex flex-wrap gap-2">
      {quick.map(([patch, text]) => {
        const count = orders.filter(order => matchesAgenda(order, { ...none, ...patch })).length, pressed = is(patch);
        return count || pressed ? <button key={text} type="button" aria-pressed={pressed} onClick={() => set(pressed ? Object.fromEntries(Object.keys(patch).map(key => [key, ""])) : patch)} className={adminUi.chip}>{text} <span className="font-normal tabular-nums">{count}</span></button> : null;
      })}
      {applied.map(([patch, text]) => <button key={text} type="button" aria-pressed aria-label={`Quitar filtro ${text}`} onClick={() => set(patch)} className={adminUi.chip}>{text} <span aria-hidden="true">×</span></button>)}
    </div>
    {orders.length ? <p className="mt-4 text-sf-muted">{agendaSummary(agenda.openCount, agenda.owed)}. No reservan stock: se descuenta al entregar.</p> : null}
    {agenda.groups.map(group => <section key={group.key} aria-labelledby={`grupo-${group.key}`} className="mt-6">
      <h2 id={`grupo-${group.key}`} className={adminUi.subtitle + (group.key === "late" ? " text-sf-danger" : "")}>{group.title} <span className="ml-1 font-normal text-sf-muted tabular-nums">{group.orders.length}</span></h2>
      <ul className={adminUi.list + " mt-2.5"}>{group.orders.map(order => <OrderRow key={order.id} order={order} today={today} stock={stock} />)}</ul>
    </section>)}
    {empty ? <div className={adminUi.empty + " mt-6"}>
      <p className="font-semibold text-sf-heading">{narrowed ? "No hay encargos con esa búsqueda" : orders.length ? "Nada pendiente de entregar" : "Todavía no hay encargos"}</p>
      {narrowed ? <button type="button" onClick={() => setFilters(none)} className={adminUi.link}>Sacar búsqueda y filtros</button> : null}
    </div> : null}
    {agenda.closed.length ? <details key={String(narrowed)} open={narrowed} className="mt-8 border-t border-sf-border">
      <summary className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-2 font-semibold text-sf-olive focus-visible:outline-2 focus-visible:outline-sf-olive">Entregados y cancelados <span className="font-normal text-sf-muted tabular-nums">{agenda.closed.length}</span>{moneyKept ? <span className="font-semibold text-sf-warning">{moneyKept === 1 ? "1 cancelado con plata cobrada" : `${moneyKept} cancelados con plata cobrada`}</span> : null}</summary>
      <ul className={adminUi.list + " mt-1"}>{agenda.closed.map(order => <OrderRow key={order.id} order={order} today={today} stock={stock} />)}</ul>
    </details> : null}
  </>;
}
