export type CustomerNameRow = { id: string; customer_name: string | null; sale_name: string | null };

/** Client of each sale, for the owner's list only: encargos keep it in a column and store sales in their metadata.
 * Kept apart from the reporting whitelist, which has no contacts. An empty page ends the read; it is never partial. */
export async function readCustomerNames(page: (afterId: string | null) => Promise<CustomerNameRow[]>, maxPages = 10000) {
  const names = new Map<string, string>();
  let after: string | null = null;
  for (let n = 0; n < maxPages; n++) {
    const rows = await page(after);
    if (!rows.length) return names;
    for (const row of rows) {
      if (!row.id || (after !== null && row.id <= after)) throw new Error("COMMERCIAL_NON_MONOTONIC_PAGE");
      const name = (row.customer_name ?? row.sale_name ?? "").trim();
      if (name) names.set(row.id, name);
      after = row.id;
    }
  }
  throw new Error("COMMERCIAL_READ_LIMIT_EXCEEDED_NO_PARTIAL_REPORT");
}
