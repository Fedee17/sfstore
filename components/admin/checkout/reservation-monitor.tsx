import { adminUi } from "@/components/admin/admin-ui";
import { ReleaseCheckoutReservationsForm } from "@/components/admin/checkout-manual-forms";
import { More } from "@/components/admin/consulta/reply-parts";
import { dangerNote, Facts, RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton } from "@/components/admin/orders/side-panel";
import { checkoutBuyerName, checkoutItemsText, orderPanelId, reservationsNeedAttention } from "@/lib/admin/checkout-inbox";
import { checkoutDate, checkoutMoney } from "@/lib/admin/checkout-presentation";
import type { AdminCheckoutRow, CheckoutExpirationHealth } from "@/services/checkout-manual-admin";
import { ReadFailure } from "./inbox";
import { CheckoutOrderPanel } from "./order-card";

const runStatus: Record<string, string> = { completed: "Bien", partial: "A medias", failed: "Falló", skipped_running: "Salteada: ya había otra en curso" };

export function ReservationMonitor({ health, orders, now }: { health: CheckoutExpirationHealth | null; orders: AdminCheckoutRow[] | null; now: string }) {
  const trouble = health ? reservationsNeedAttention(health) : true;
  const release = Boolean(health && (health.due > 0 || trouble));
  return <>
    {!health ? <ReadFailure message="No se pudo consultar el control de reservas. Reintentá antes de liberar." /> : null}
    {health && trouble ? <p role="alert" className={dangerNote + " mt-5"}>{health.due ? `Hay ${health.due} ${health.due === 1 ? "reserva vencida" : "reservas vencidas"} sin liberar.` : "El control automático tiene atrasos o errores."} Mirá las últimas veces antes de seguir.</p> : null}
    {release ? <div className="mt-5"><ReleaseCheckoutReservationsForm primary /></div> : null}
    {!orders ? <ReadFailure message="No pudimos cargar las reservas. No se muestran resultados parciales." />
      : orders.length ? <ul className={adminUi.list + " mt-6"}>{orders.map(order => {
        const reported = order.report?.status === "pending", expired = Date.parse(order.expires_at) <= Date.parse(now);
        return <li key={order.order_id} className={rowItem}><PanelButton panel={orderPanelId(order.order_id)} className={rowClass}>
          <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{checkoutBuyerName(order)}</span><span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{checkoutItemsText(order.items)}</span></span>
          <RowFigure amount={checkoutMoney(order.result.total)} detail={reported ? "Avisó que pagó" : `${expired ? "Venció" : "Vence"} ${checkoutDate(order.expires_at)}`} tone={expired && !reported ? "warning" : undefined} />
        </PanelButton></li>;
      })}</ul> : <p className={adminUi.empty + " mt-6"}>Ninguna reserva en espera</p>}
    {health ? <More title="Control automático" hint={trouble ? "con errores" : health.monitoringEnabled ? "al día" : "apagado"} className="mt-8">
      <Facts rows={[["Vencidas para liberar", health.due], ["Con pago informado, protegidas", health.protectedReports], ["Última ejecución", checkoutDate(health.lastProgressAt)], ["Se ejecuta", health.monitoringEnabled ? `Cada ${health.intervalSeconds} segundos` : "La ejecución automática no está activada."]]} />
      <h3 className="mt-6 mb-1 font-semibold">Últimas veces</h3>
      {health.recentRuns.length ? <ol className="grid gap-2">{health.recentRuns.map((run, index) => <li key={index}>{checkoutDate(run.finished_at)}: {runStatus[run.status] ?? run.status}<span className="block text-sm text-sf-muted">Liberadas {run.released}, pendientes {run.due_after}, errores {run.failed_orders}</span></li>)}</ol> : <p className="text-sf-muted">Sin ejecuciones registradas.</p>}
      {release ? null : <div className="mt-6"><ReleaseCheckoutReservationsForm /></div>}
    </More> : null}
    {orders?.map(order => <CheckoutOrderPanel key={order.order_id} order={order} now={now} />)}
  </>;
}
