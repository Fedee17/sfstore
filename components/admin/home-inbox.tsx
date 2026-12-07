import Link from "next/link";
import { AdminIcon } from "@/components/admin/admin-icons";
import { getAdminProductPublications } from "@/services/admin";
import { getStockCoverage } from "@/services/commercial-history";
import { listCustomerOrders } from "@/services/customer-orders";
import { countCheckoutInboxes, listExpiringCheckoutReservations } from "@/services/checkout-manual-admin";
import { buildHomeInbox, RESERVATION_WARNING_HOURS, type InboxTone } from "@/lib/admin/home-inbox";
import { commercialDate } from "@/lib/commercial-reporting/periods";

const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-5";
const dot: Record<InboxTone, string> = { critical: "bg-sf-danger", warning: "bg-sf-warning", info: "bg-sf-muted/50" };
const badge: Record<InboxTone, string> = { critical: "bg-sf-danger-soft text-sf-danger", warning: "bg-sf-warning-soft text-sf-warning", info: "bg-sf-olive-soft text-sf-deep" };
const toneLabel: Record<InboxTone, string> = { critical: "Urgente", warning: "Hoy", info: "Cuando puedas" };

export async function HomeInbox() {
  // Each source fails on its own: a failure is shown as «No pudimos revisar», never as «nada pendiente».
  const now = new Date().toISOString(), until = new Date(Date.parse(now) + RESERVATION_WARNING_HOURS * 3600000).toISOString();
  const [orders, coverage, products, reservations, checkout] = await Promise.all([
    Promise.all((["pending", "ordered", "ready"] as const).map(status => listCustomerOrders({ status }))).then(groups => groups.flat()).catch(() => null),
    getStockCoverage().catch(() => null),
    getAdminProductPublications({ requireComplete: true }).then(result => result.error ? null : result.data ?? []).catch(() => null),
    listExpiringCheckoutReservations(until).catch(() => null),
    countCheckoutInboxes().catch(() => null),
  ]);
  const inbox = buildHomeInbox({ today: commercialDate(now), now, orders, coverage, products, reservations, checkout });
  return <div className="mt-3 grid gap-3">
    {inbox.items.length ? <ul className="overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">{inbox.items.map(item => <li key={item.key} className="border-t border-sf-border/70 first:border-t-0"><Link href={item.href} className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive">
      <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dot[item.tone]}`} />
      <span className="min-w-0 flex-1"><span className="block font-semibold">{item.title}</span><span className="mt-0.5 block text-sm text-sf-muted">{item.detail}</span></span>
      <span className={`hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold sm:inline ${badge[item.tone]}`}><span className="sr-only">Prioridad: </span>{toneLabel[item.tone]}</span>
      <AdminIcon name="chevron" className="size-4 shrink-0 -rotate-90 text-sf-muted transition-transform group-hover:translate-x-0.5" />
    </Link></li>)}</ul> : inbox.unavailable.length ? null : <p className={`${panel} text-sm text-sf-muted`}>No hay encargos vencidos ni listos, pedidos web por entregar, cotizaciones pendientes, reservas web por vencer, productos por agotarse ni fichas incompletas.</p>}
    {inbox.unavailable.length ? <p role="alert" className="text-sm text-sf-warning">No pudimos revisar {inbox.unavailable.join(", ")}. Recargá para reintentar.</p> : null}
  </div>;
}
