/**
 * Most visited perfumes for «Los más elegidos» (owner decision 10/12/2026). The browser reports each product page at
 * most once per tab (no cookie, no identifier); the database keeps only a total per day and product
 * (202612100003_product_views.sql). A product needs PRODUCT_VIEWS_MIN visits in the window to lead the row.
 */
export const PRODUCT_VIEWS_WINDOW_DAYS = 30;
export const PRODUCT_VIEWS_MIN = 3;

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function parseViewedProductId(raw: unknown): string | null {
  return typeof raw === "string" && uuid.test(raw) ? raw.toLowerCase() : null;
}
