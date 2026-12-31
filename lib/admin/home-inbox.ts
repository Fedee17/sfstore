import type { AdminProduct } from "../../services/admin.ts";
import { catalogIssues } from "./catalog-review.ts";
import { commercialDate } from "../commercial-reporting/periods.ts";
import { visitLabel, visitNeedsReminder, visitTime, type VisitRow } from "../showroom.ts";
import type { StockCoverage } from "./stock-health.ts";

export type InboxTone = "critical" | "warning" | "info";
export type InboxItem = { key: string; tone: InboxTone; count: number; title: string; detail: string; href: string; /** Visits to remind one by one, instead of a link to a list. */ reminders?: readonly VisitRow[] };
type InboxOrder = { id: string; status: string; estimated_date: string | null; customer_name?: string | null };
/** A pending web reservation; reported means the buyer already sent a payment notice, so it no longer expires. */
export type InboxReservation = { expires_at: string; reported: boolean };
export const RESERVATION_WARNING_HOURS = 6;
const OPEN_ORDER = new Set(["pending", "ordered", "ready"]);
const rank: Record<InboxTone, number> = { critical: 0, warning: 1, info: 2 };
const plural = (count: number, one: string, many: string) => count === 1 ? one : many;
const shortDate = (date: string) => date.slice(8, 10) + "/" + date.slice(5, 7);
/** «Lucía, para el 16/12 · Martín y 2 más»: who is waiting, without opening the list. Empty when no order carries a name. */
function customers(orders: readonly InboxOrder[], withDate: boolean) {
  const named = orders.filter(order => order.customer_name?.trim());
  const shown = named.slice(0, 3).map(order => order.customer_name!.trim() + (withDate && order.estimated_date ? ", para el " + shortDate(order.estimated_date) : ""));
  return shown.length ? shown.join(" · ") + (orders.length > shown.length ? " y " + (orders.length - shown.length) + " más" : "") : "";
}

/** Today's to-do list for the home screen. A null source failed to load: it is reported, never shown as zero. */
export function buildHomeInbox(input: {
  today: string;
  now: string;
  orders: readonly InboxOrder[] | null;
  coverage: ReadonlyMap<string, Pick<StockCoverage, "risk">> | null;
  products: readonly AdminProduct[] | null;
  reservations: readonly InboxReservation[] | null;
  /** Paid web orders still to deliver and shipping quotes waiting for a price. */
  checkout: { deliver: number; quotes: number } | null;
  /** Upcoming showroom visits: on weekdays the store opens only for them. */
  visits?: readonly VisitRow[] | null;
  /** Sales of today whose amounts do not reconcile; the day summary already counted them. */
  salesToReview?: number;
}) {
  const items: InboxItem[] = [], unavailable: string[] = [];
  if (input.orders) {
    const open = input.orders.filter(order => OPEN_ORDER.has(order.status));
    const overdue = open.filter(order => order.estimated_date !== null && order.estimated_date < input.today);
    const ready = open.filter(order => order.status === "ready");
    if (overdue.length) items.push({ key: "overdue-orders", tone: "critical", count: overdue.length, href: "/admin/pedidos",
      title: `Resolver ${overdue.length} ${plural(overdue.length, "encargo atrasado", "encargos atrasados")}`, detail: customers(overdue, true) || "La fecha estimada ya pasó y todavía no se entregaron." });
    if (ready.length) items.push({ key: "ready-orders", tone: "warning", count: ready.length, href: "/admin/pedidos?status=ready",
      title: `Entregar ${ready.length} ${plural(ready.length, "encargo que ya llegó", "encargos que ya llegaron")}`, detail: customers(ready, false) || "Avisale al cliente y coordiná la entrega." });
  } else unavailable.push("encargos");
  if (input.visits) {
    const visits = input.visits.filter(row => !row.closed), today = visits.filter(row => commercialDate(new Date(row.starts_at).toISOString()) === input.today);
    const shown = today.length ? today : visits;
    if (shown.length) items.push({ key: "showroom-visits", tone: today.length ? "warning" : "info", count: shown.length, href: "/admin/turnos",
      title: today.length ? `Abrir el local hoy: ${today.length} ${plural(today.length, "turno", "turnos")}` : `${visits.length} ${plural(visits.length, "turno agendado", "turnos agendados")}`,
      detail: shown.slice(0, 3).map(row => `${row.name}, ${today.length ? visitTime(row.starts_at) : visitLabel(row.starts_at)}`).join(" · ") + (shown.length > 3 ? ` y ${shown.length - 3} más` : "") });
    const remind = visits.filter(row => visitNeedsReminder(row, input.today));
    if (remind.length) items.push({ key: "visit-reminders", tone: "warning", count: remind.length, href: "/admin/turnos", reminders: remind,
      title: `Recordar ${remind.length} ${plural(remind.length, "turno", "turnos")} de mañana`, detail: "" });
  } else if (input.visits === null) unavailable.push("turnos");
  if (input.reservations) {
    const now = Date.parse(input.now), limit = now + RESERVATION_WARNING_HOURS * 3600000;
    const expiring = input.reservations.filter(row => !row.reported && Date.parse(row.expires_at) >= now && Date.parse(row.expires_at) <= limit).length;
    if (expiring) items.push({ key: "expiring-reservations", tone: "warning", count: expiring, href: "/admin/checkout?view=orders",
      title: `${expiring} ${plural(expiring, "reserva web vence", "reservas web vencen")} en menos de ${RESERVATION_WARNING_HOURS} horas`,
      detail: "El cliente todavía no pagó ni avisó el pago. Si no paga a tiempo, el stock se libera solo." });
  } else unavailable.push("reservas web");
  if (input.checkout) {
    const { deliver, quotes } = input.checkout;
    if (deliver) items.push({ key: "web-deliveries", tone: "warning", count: deliver, href: "/admin/checkout",
      title: `Entregar ${deliver} ${plural(deliver, "pedido web", "pedidos web")}`, detail: "Ya están pagados: despachalos o avisá que están listos para retirar." });
    if (quotes) items.push({ key: "shipping-quotes", tone: "warning", count: quotes, href: "/admin/checkout?view=quotes",
      title: `Cotizar ${quotes} ${plural(quotes, "envío", "envíos")}`, detail: "El comprador espera el costo del envío para poder pagar." });
  } else unavailable.push("pedidos web");
  const review = input.salesToReview ?? 0;
  if (review) items.push({ key: "sales-review", tone: "warning", count: review, href: "/admin/ventas",
    title: `Revisar los importes de ${review} ${plural(review, "venta", "ventas")} de hoy`, detail: "Los importes registrados no cierran." });
  if (input.coverage) {
    const risk = [...input.coverage.values()].filter(row => row.risk).length;
    if (risk) items.push({ key: "stock-risk", tone: "warning", count: risk, href: "/admin/inventario?stock=risk",
      title: `Reponer ${risk} ${plural(risk, "producto", "productos")}`, detail: "Al ritmo de los últimos 30 días se acaban en menos de 10 días." });
  } else unavailable.push("stock");
  if (input.products) {
    const incomplete = input.products.filter(product => product.status === "active" && catalogIssues(product).length > 0).length;
    if (incomplete) items.push({ key: "incomplete-products", tone: "info", count: incomplete, href: "/admin/productos?review=incomplete&status=active",
      title: `Completar ${incomplete} ${plural(incomplete, "ficha activa", "fichas activas")}`, detail: "Les falta foto, precio o costo." });
  } else unavailable.push("fichas");
  items.sort((a, b) => rank[a.tone] - rank[b.tone] || b.count - a.count);
  return { items, unavailable };
}
