import Link from "next/link";
import { adminUi } from "@/components/admin/admin-ui";
import { MercadoPagoRecheckForm } from "@/components/admin/checkout-manual-forms";
import { LinkPending } from "@/components/admin/link-pending";
import { dangerNote, RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import type { CheckoutInboxGroup, CheckoutInboxRow } from "@/lib/admin/checkout-inbox";
import { CheckoutRefreshButton } from "./refresh-button";

/** A reading that failed. It never lets the screen say that everything is up to date. */
export function ReadFailure({ message }: { message: string }) {
  return <p role="alert" className={dangerNote + " mt-5 flex flex-wrap items-center justify-between gap-x-4"}>{message} <CheckoutRefreshButton label="Reintentar" /></p>;
}

function InboxRow({ row }: { row: CheckoutInboxRow }) {
  const content = <>
    <span className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[172px_minmax(0,1fr)] sm:items-center">
      <span className={"font-semibold " + (row.urgent ? "text-sf-danger" : "text-sf-olive")}>{row.verb}</span>
      <span className="min-w-0"><span className="block font-semibold wrap-anywhere">{row.name}</span><span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{row.context}</span></span>
    </span>
    <RowFigure amount={row.amount} detail={row.detail} tone={row.tag ? "warning" : undefined} />
  </>;
  return <li className={rowItem}>{row.panel ? <PanelButton panel={row.panel} className={rowClass}>{content}</PanelButton> : <Link href={row.href!} className={rowClass}>{content}<LinkPending /></Link>}</li>;
}

export function CheckoutInbox({ groups, complete }: { groups: CheckoutInboxGroup[]; complete: boolean }) {
  if (!groups.length) return complete ? <div className={adminUi.empty + " mt-6"}><p className="font-semibold text-sf-heading">Nada para preparar ni resolver</p><p className="mt-1">Cuando entre un pago, el pedido aparece acá.</p></div> : null;
  return groups.map(group => <section key={group.key} aria-labelledby={`grupo-${group.key}`} className="mt-7">
    <h2 id={`grupo-${group.key}`} className={adminUi.subtitle}>{group.title} <span className="ml-1 font-normal text-sf-muted tabular-nums">{group.rows.length}</span></h2>
    <ul className={adminUi.list + " mt-2.5"}>{group.rows.map(row => <InboxRow key={row.key} row={row} />)}</ul>
  </section>);
}

const recheckPanel = "consultar-pago";
export function MercadoPagoRecheckRow() {
  return <li className={rowItem}><PanelButton panel={recheckPanel} className={rowClass}><span className="font-semibold">Un cliente pagó y no aparece</span></PanelButton></li>;
}
export function MercadoPagoRecheckPanel() {
  return <SidePanel id={recheckPanel} title="Un cliente pagó y no aparece" subtitle="Consultar pago en Mercado Pago"><MercadoPagoRecheckForm primary /></SidePanel>;
}

/** What is not daily work: one quiet list under the inbox. */
export function CheckoutElsewhere({ due, healthKnown }: { due: number; healthKnown: boolean }) {
  const links: [string, string, string, boolean][] = [["orders", "Todos los pedidos", "", false], ["monitor", "Reservas sin pagar", !healthKnown ? "No se pudo consultar" : due ? `${due} ${due === 1 ? "vencida" : "vencidas"}` : "Ninguna vencida", !healthKnown || due > 0], ["envios", "Costos de envío", "", false]];
  const [orders, ...rest] = links.map(([view, label, detail, bad]) => <li key={view} className={rowItem}><Link href={`/admin/checkout?view=${view}`} className={rowClass + " justify-between"}><span className="font-semibold">{label}</span><LinkPending />{detail ? <RowFigure detail={detail} tone={bad ? "danger" : undefined} /> : null}</Link></li>);
  return <ul aria-label="Más de los pedidos web" className={adminUi.list + " mt-12"}>{orders}<MercadoPagoRecheckRow />{rest}</ul>;
}
