import { commercialDate } from "../commercial-reporting/periods.ts";
import { adminMoney } from "./money.ts";
import { matchesOrderSearch } from "./order-search.ts";
import { CUSTOMER_ORDER_STATUS_LABELS, isCustomerOrderEditable, type CustomerOrderStatus } from "../orders/workflow.ts";

// Encargos ordered by what was promised to the client (owner approval 19/12/2026). Pure rules for the list and the detail.
export type AgendaOrder = {
  id: string; order_number: string; status: CustomerOrderStatus; payment_status: string; customer_name: string; customer_phone: string | null;
  estimated_date: string | null; created_at: string; total: number; totalPaid: number; remainingAmount: number;
  order_items: { product_id: string | null; product_name: string; quantity: number }[];
};
export type AgendaFilters = { search: string; status: string; paymentStatus: string; date: string };

/** «Pendiente» says nothing about what to do: in this window the first step is to order it from the supplier. */
export const ENCARGO_STATUS_LABELS: Record<CustomerOrderStatus, string> = { ...CUSTOMER_ORDER_STATUS_LABELS, pending: "Por encargar", ready: "Listo" };
/** «owed» is the quick filter of what is still to be collected; the others are the payment states of the store. */
export const ENCARGO_PAYMENT_LABELS: Record<string, string> = { owed: "Falta cobrar", pending: "Sin ningún pago", partial: "Con seña", paid: "Pagado", refunded: "Reintegrado" };

const DAY = 86_400_000;
export const daysUntil = (date: string, today: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
export const shortDay = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const plural = (count: number) => `${count} ${count === 1 ? "día" : "días"}`;

/** When it was promised, in the words of the owner. */
export function promisedText(date: string | null, today: string, open = true) {
  if (!date) return "Sin fecha prometida";
  if (!open) return shortDay(date);
  const days = daysUntil(date, today);
  return `${shortDay(date)}, ${days < 0 ? `${plural(-days)} de atraso` : days === 0 ? "es hoy" : days === 1 ? "es mañana" : `faltan ${plural(days)}`}`;
}

export const owes = (order: AgendaOrder) => isCustomerOrderEditable(order.status) && order.remainingAmount > 0;
/** Money collected on a cancelled order: cancelling never gives it back. */
export const keepsMoney = (order: AgendaOrder) => order.status === "cancelled" && order.totalPaid > 0 && order.payment_status !== "refunded";

export function matchesAgenda(order: AgendaOrder, filters: AgendaFilters) {
  if (filters.status && order.status !== filters.status) return false;
  if (filters.paymentStatus === "owed" ? !owes(order) : filters.paymentStatus && order.payment_status !== filters.paymentStatus) return false;
  if (filters.date && commercialDate(order.created_at) !== filters.date) return false;
  return matchesOrderSearch(filters.search, [order.customer_name, order.customer_phone, order.order_number, ...order.order_items.map(item => item.product_name)]);
}

/** Products a ready order cannot hand over with the stock of now. Unknown products are left to the delivery itself. */
export function missingStock(items: AgendaOrder["order_items"], stock: Record<string, number>) {
  return items.filter(item => item.product_id !== null && stock[item.product_id] !== undefined && stock[item.product_id] < item.quantity);
}

const dueGroups = [["late", "Atrasados"], ["today", "Para hoy"], ["week", "Próximos 7 días"], ["later", "Más adelante"], ["none", "Sin fecha prometida"]] as const;
const dueGroup = (order: AgendaOrder, today: string): (typeof dueGroups)[number][0] => {
  if (!order.estimated_date) return "none";
  const days = daysUntil(order.estimated_date, today);
  return days < 0 ? "late" : days === 0 ? "today" : days <= 7 ? "week" : "later";
};

export function buildAgenda<T extends AgendaOrder>(orders: readonly T[], filters: AgendaFilters, today: string) {
  const visible = orders.filter(order => matchesAgenda(order, filters));
  const open = visible.filter(order => isCustomerOrderEditable(order.status))
    .sort((a, b) => (a.estimated_date ?? "9999").localeCompare(b.estimated_date ?? "9999") || a.created_at.localeCompare(b.created_at));
  return {
    groups: dueGroups.map(([key, title]) => ({ key, title, orders: open.filter(order => dueGroup(order, today) === key) })).filter(group => group.orders.length),
    closed: visible.filter(order => !isCustomerOrderEditable(order.status)).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    openCount: open.length,
    owed: open.reduce((sum, order) => sum + order.remainingAmount, 0),
  };
}

export const agendaSummary = (count: number, owed: number) => [count ? `${count} por entregar` : "Nada por entregar", owed > 0 ? `${adminMoney(owed)} por cobrar` : null].filter(Boolean).join(", ");

/** The whole order in one line: quantities first, since one order can have several units. */
export function orderItemsText(items: AgendaOrder["order_items"]) {
  if (!items.length) return "Sin productos";
  const first = `${items[0].quantity > 1 ? `${items[0].quantity} × ` : ""}${items[0].product_name}`;
  return items.length === 1 ? first : `${first} y ${items.length - 1} más`;
}
