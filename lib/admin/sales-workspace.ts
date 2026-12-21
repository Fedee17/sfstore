import type { CommercialSnapshot, EvidencePolicy, SaleFact } from "../commercial-reporting/contracts.ts";
import { buildCommercialAnalytics } from "../commercial-reporting/analytics.ts";
import { buildCommercialFacts } from "../commercial-reporting/model.ts";
import { normalizeListOptions, type CommercialListOptions } from "../commercial-reporting/list-reader.ts";

const PAGE_SIZE = 20;
const normalizedText = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-AR");
const sum = (sales: readonly SaleFact[], cents: (sale: SaleFact) => number) => sales.reduce((total, sale) => total + cents(sale), 0);
/** What is still to be collected. A refunded sale has no approved payment, but nobody owes it. */
export const owedCents = (sale: SaleFact) => sale.original.payment_status === "refunded" ? 0 : sale.pendingCents;

/** `customers` is null when the names could not be read: the list still shows, and says so. */
export function buildSalesWorkspace(snapshot: CommercialSnapshot, input: CommercialListOptions, month: string, policy: EvidencePolicy, customers: ReadonlyMap<string, string> | null = new Map()) {
  const options = normalizeListOptions({ ...input, kind: "sales", paymentStatus: "" });
  const analytics = buildCommercialAnalytics(snapshot, month, policy);
  const all = buildCommercialFacts(snapshot, policy).sales.filter(sale => !sale.excluded);
  const search = normalizedText(options.search);
  const dated = Boolean(options.date || options.from || options.to);
  // Looking for something or for debts means "wherever it is"; only then does the chosen month step aside.
  const everyDate = !dated && Boolean(options.allDates || search || options.pending);
  const filtered = all.filter(sale => {
    if (options.origin !== "all" && sale.original.historical_import !== (options.origin === "historical")) return false;
    if (options.channel === "store" && !sale.original.historical_import && sale.original.channel !== "store") return false;
    if (options.channel !== "all" && options.channel !== "store" && sale.original.channel !== options.channel) return false;
    if (options.pending && !owedCents(sale)) return false;
    if (options.date && sale.occurredOn !== options.date) return false;
    if (options.from && sale.occurredOn < options.from || options.to && sale.occurredOn > options.to) return false;
    if (!dated && !everyDate && !sale.occurredOn.startsWith(month)) return false;
    return !search || normalizedText([sale.original.order_number ?? "", customers?.get(sale.id) ?? "", ...sale.lines.map(line => line.product_name)].join(" ")).includes(search);
  }).sort(newestFirst);
  const dayCents = new Map<string, number>();
  for (const sale of filtered) if (sale.confirmed) dayCents.set(sale.occurredOn, (dayCents.get(sale.occurredOn) ?? 0) + sale.totalCents);
  const owed = all.filter(sale => owedCents(sale) > 0);
  const debtors = owed.filter(sale => !sale.original.historical_import && sale.original.channel !== "web").sort((a, b) => newestFirst(b, a));
  return {
    analytics, options, everyDate, dayCents,
    customers: customers ?? new Map<string, string>(), customersRead: customers !== null,
    debts: {
      sales: debtors, totalCents: sum(debtors, owedCents),
      web: owed.filter(sale => !sale.original.historical_import && sale.original.channel === "web").length,
      excel: owed.filter(sale => sale.original.historical_import).length,
    },
    sales: filtered.slice(0, options.page * PAGE_SIZE), total: filtered.length, page: options.page,
    filteredCents: sum(filtered, sale => sale.totalCents), filteredPendingCents: sum(filtered, owedCents),
  };
}

function newestFirst(a: SaleFact, b: SaleFact) {
  return b.occurredOn.localeCompare(a.occurredOn) || b.original.created_at.localeCompare(a.original.created_at) || a.id.localeCompare(b.id);
}
