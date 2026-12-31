import Link from "next/link";
import { adminUi } from "@/components/admin/admin-ui";
import { VisitReminders } from "@/components/admin/showroom/visit-message-link";
import { RetryButton } from "@/components/admin/retry-button";
import { getAdminProductPublications } from "@/services/admin";
import { getStockCoverage } from "@/services/commercial-history";
import { listCustomerOrders } from "@/services/customer-orders";
import { countCheckoutInboxes, listExpiringCheckoutReservations } from "@/services/checkout-manual-admin";
import { listShowroomVisits } from "@/services/showroom";
import { buildHomeInbox, RESERVATION_WARNING_HOURS, type InboxItem } from "@/lib/admin/home-inbox";
import { commercialDate } from "@/lib/commercial-reporting/periods";

/** A label only for what is out of the ordinary; the two lists already say what can wait. */
function Mark({ item }: { item: InboxItem }) {
  if (item.tone === "critical") return <span className={adminUi.tag + " bg-sf-danger-soft text-sf-danger"}>Urgente</span>;
  if (item.key === "expiring-reservations") return <span className={adminUi.tag + " bg-sf-warning-soft text-sf-warning"}>Por vencer</span>;
  return null;
}

function TaskList({ title, items }: { title: string; items: readonly InboxItem[] }) {
  return <section className="mt-8 lg:mt-10">
    <h2 className={adminUi.subtitle}>{title}</h2>
    <ul className={adminUi.list + " mt-3"}>{items.map(item => <li key={item.key} className="border-t border-sf-border first:border-t-0">{item.reminders ? <VisitReminders title={item.title} visits={item.reminders} /> : <Link href={item.href} className="flex min-h-[72px] items-center gap-3 px-3.5 py-3 transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-sf-olive sm:px-[18px]">
      <span className="min-w-0 flex-1"><span className="block font-semibold">{item.title}</span><span className="mt-0.5 block text-[.9375rem] text-sf-muted">{item.detail}</span></span>
      <Mark item={item} />
    </Link>}</li>)}</ul>
  </section>;
}

export async function HomeInbox({ salesToReview }: { salesToReview: number }) {
  // Each source fails on its own: a failure is shown as «No pudimos revisar», never as «nada pendiente».
  const now = new Date().toISOString(), until = new Date(Date.parse(now) + RESERVATION_WARNING_HOURS * 3600000).toISOString();
  const [orders, coverage, products, reservations, checkout, visits] = await Promise.all([
    Promise.all((["pending", "ordered", "ready"] as const).map(status => listCustomerOrders({ status }))).then(groups => groups.flat()).catch(() => null),
    getStockCoverage().catch(() => null),
    getAdminProductPublications({ requireComplete: true }).then(result => result.error ? null : result.data ?? []).catch(() => null),
    listExpiringCheckoutReservations(until).catch(() => null),
    countCheckoutInboxes().catch(() => null),
    listShowroomVisits().catch(() => null),
  ]);
  const inbox = buildHomeInbox({ today: commercialDate(now), now, orders, coverage, products, reservations, checkout, visits, salesToReview });
  const urgent = inbox.items.filter(item => item.tone !== "info"), later = inbox.items.filter(item => item.tone === "info");
  return <>
    {inbox.unavailable.length ? <div role="alert" className="mt-8 flex flex-wrap items-center justify-between gap-x-4 rounded-[14px] bg-sf-warning-soft px-4 py-2 font-medium text-sf-warning"><span>No pudimos revisar {inbox.unavailable.join(", ")}. Puede haber algo pendiente ahí.</span><RetryButton /></div> : null}
    {urgent.length ? <TaskList title="Para hacer ahora" items={urgent} /> : null}
    {later.length ? <TaskList title="Cuando puedas" items={later} /> : null}
    {!inbox.items.length && !inbox.unavailable.length ? <section className="mt-8 lg:mt-10"><h2 className={adminUi.subtitle}>Para hacer ahora</h2><div className={adminUi.list + " mt-3 px-[18px] py-5"}><p className="font-semibold">Nada pendiente</p><p className="mt-0.5 text-[.9375rem] text-sf-muted">Encargos, pedidos web, envíos, reservas, stock y fichas están al día.</p></div></section> : null}
  </>;
}
