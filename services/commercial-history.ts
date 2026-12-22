import "server-only";

import { cache } from "react";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { COMMERCIAL_EVIDENCE } from "@/lib/commercial-reporting/evidence";
import { readCompleteSnapshot } from "@/lib/commercial-reporting/reader";
import { createCommercialPageReader } from "@/lib/commercial-reporting/postgrest";
import type { MonthReport } from "@/lib/commercial-reporting/contracts";
import { buildCommercialDay } from "@/lib/commercial-reporting/daily";
import { buildCommercialMonth } from "@/lib/commercial-reporting/model";
import { commercialDate, sourceDate, validateMonth } from "@/lib/commercial-reporting/periods";

/** One complete history read per request, shared by every report on the page (e.g. home totals and stock coverage).
 * React cache is scoped to a single server request: never shared across users. Consumers must not mutate the snapshot. */
const readAdminCommercialSnapshot = cache(async () => {
  await requireAdminSession();
  return readCompleteSnapshot(createCommercialPageReader(getSupabaseAdminClient()));
});

export async function getCommercialDay(day = commercialDate(new Date().toISOString())) {
  sourceDate(day);
  return buildCommercialDay(await getCommercialMonth(day.slice(0, 7)), day);
}

/** No route or Server Action: authorized server consumers only.
 * Guard BEFORE constructing the privileged client. No cross-user caching. */
export async function getCommercialMonth(month: string): Promise<MonthReport> {
  await requireAdminSession();
  validateMonth(month); // Reject invalid requests before any read.
  return buildCommercialMonth(await readAdminCommercialSnapshot(), month, COMMERCIAL_EVIDENCE);
}

/** Bounded list/detail extension: parent page first, child relations only for its IDs. */
export async function getCommercialList(options: import("@/lib/commercial-reporting/list-reader").CommercialListOptions) {
  await requireAdminSession();
  const {createCommercialScopedReader,readCommercialList}=await import("@/lib/commercial-reporting/list-reader");
  return readCommercialList(createCommercialScopedReader(getSupabaseAdminClient()),options,COMMERCIAL_EVIDENCE);
}
export async function getHistoricalCommercialRecord(kind:"sales"|"purchases",id:string) {
  const result=await getCommercialList({kind,id,origin:"historical"});
  return {sale:result.sales[0]??null,purchase:result.purchases[0]??null};
}

/** Same month contract, one paginated snapshot for selected month + comparison/trend. */
export async function getCommercialAnalytics(month: string) {
  await requireAdminSession();
  const { analyticsMonths, buildCommercialAnalytics } = await import("@/lib/commercial-reporting/analytics");
  analyticsMonths(month); // Validate before constructing a client or issuing queries.
  return buildCommercialAnalytics(await readAdminCommercialSnapshot(), month, COMMERCIAL_EVIDENCE);
}

/** «Rotación y horarios»: the last 90 days up to today, independent of any month. Rotation and heatmap are advisory:
 * each failure hides only its own block. */
export async function getSalesRotation() {
  await requireAdminSession();
  const client = getSupabaseAdminClient();
  // Only our own uppercase error codes are shown to the admin; anything else is reported as UNKNOWN.
  const failureCode = (cause: unknown) => cause instanceof Error && /^[A-Z][A-Z0-9_]{2,80}$/.test(cause.message) ? cause.message : "UNKNOWN";
  const stockRead = import("@/lib/admin/stock-health-reader").then(({ readStockSnapshot }) => readStockSnapshot(client))
    .then(stock => ({ stock, code: null }), cause => ({ stock: null, code: failureCode(cause) }));
  const snapshot = await readAdminCommercialSnapshot();
  const stockResult = await stockRead;
  const [{ buildCommercialFacts }, { buildCatalogAbc }, { buildSalesHeatmap }] = await Promise.all([
    import("@/lib/commercial-reporting/model"), import("@/lib/admin/catalog-abc"), import("@/lib/admin/sales-heatmap")]);
  const facts = buildCommercialFacts(snapshot, COMMERCIAL_EVIDENCE);
  let rotation = null, rotationError: string | null = stockResult.code;
  if (stockResult.stock) {
    try { rotation = buildCatalogAbc(facts.sales, stockResult.stock, COMMERCIAL_EVIDENCE); }
    catch (cause) { rotation = null; rotationError = failureCode(cause); }
  }
  // Last 90 days and the whole history, to switch on screen.
  let heatmap = null;
  try { heatmap = { recent: buildSalesHeatmap(facts.sales), all: buildSalesHeatmap(facts.sales, new Date(), null) }; } catch { heatmap = null; }
  return { rotation, rotationError, heatmap };
}

/** What to restock and what has not sold for 60 days; same sales evidence and snapshot as the sales list. */
export async function getStockHealth() {
  await requireAdminSession();
  const { buildCommercialFacts } = await import("@/lib/commercial-reporting/model");
  const { buildStockHealth } = await import("@/lib/admin/stock-health");
  const { readStockSnapshot } = await import("@/lib/admin/stock-health-reader");
  const [snapshot, stockSnapshot] = await Promise.all([readAdminCommercialSnapshot(), readStockSnapshot(getSupabaseAdminClient())]);
  return buildStockHealth(buildCommercialFacts(snapshot, COMMERCIAL_EVIDENCE).sales, stockSnapshot, COMMERCIAL_EVIDENCE);
}
/** Days of stock per SKU for the availability screen. */
export async function getStockCoverage() {
  await requireAdminSession();
  const { stockCoverageById } = await import("@/lib/admin/stock-health");
  return stockCoverageById(await getStockHealth());
}

/** One complete read for the sales dashboard and its filtered/paginated history. */
export async function getSalesWorkspace(options: import("@/lib/commercial-reporting/list-reader").CommercialListOptions, month: string) {
  await requireAdminSession();
  const { validateMonth } = await import("@/lib/commercial-reporting/periods");
  const { normalizeListOptions } = await import("@/lib/commercial-reporting/list-reader");
  validateMonth(month); normalizeListOptions(options);
  const { buildSalesWorkspace } = await import("@/lib/admin/sales-workspace");
  // Names are a help, not the report: if they cannot be read the list still shows and says so.
  const names = readSaleCustomers().catch(() => null);
  const snapshot = await readAdminCommercialSnapshot();
  return buildSalesWorkspace(snapshot, options, month, COMMERCIAL_EVIDENCE, await names);
}

async function readSaleCustomers() {
  const { readCustomerNames } = await import("@/lib/admin/sales-customers");
  const client = getSupabaseAdminClient();
  return readCustomerNames(async after => {
    let query = client.from("orders").select("id,customer_name,sale_name:metadata->>customer_name").order("id", { ascending: true }).limit(1000);
    if (after !== null) query = query.gt("id", after);
    const { data, error } = await query.abortSignal(AbortSignal.timeout(15000));
    if (error || !data) throw new Error("SALE_CUSTOMERS_READ_FAILED");
    return data as unknown as import("@/lib/admin/sales-customers").CustomerNameRow[];
  });
}
