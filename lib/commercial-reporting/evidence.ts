import type { EvidencePolicy } from "./contracts.ts";

/** Reviewed identifiers only: no customers, auth users, credentials or private reports. */
export const COMMERCIAL_EVIDENCE: EvidencePolicy = {
  version: "2026-12-08-mp-checks-v3",
  // Registry from the authorized 2026-10-16 acceptance, not name-based matching.
  excludedOrderIds: [
    "349d9f2a-d7dc-4ea8-bb11-75499cb59e18",
    // Owner request 08/12: the $100 «Prueba Mercado Pago - no comprar» checks of 02/12–04/12 (expired or refunded).
    "f78dd2db-94eb-446e-b997-3c3fca025bdb",
    "3ab8672e-68dd-40d1-99ab-4ddb9e300c88",
    "61d90046-7737-4e84-8441-78bf19ca594e",
    "32fe1716-ca06-41c4-8892-99ac1776522d",
    "c7b40ba8-a12b-4454-81b7-e472021387b7",
    // Owner confirmation 08/12: the «pepito» order SF-bc09989c was a test.
    "bc09989c-532b-45c2-b2cb-a1e6ac9f65ca",
    // Owner confirmation 08/12: the «pepito» Afnan 9 PM Elixir order SF-c87ad085 was a test.
    "c87ad085-0fff-47e5-a877-ba105792e339",
  ],
  excludedPurchaseIds: [],
  excludedProductIds: [
    "9f8334ac-4a0d-42c9-975e-f580c564a0d5",
    "9d779bd4-b545-4f6e-a984-580d29015de9",
  ],
  excludedCategoryIds: [
    "c4a8867a-e2dc-45dd-9040-d649f85aa97d",
    "2bee1ca8-c78e-4815-8d03-8a32823f0ced",
  ],
  // This is not an assertion that all future/unknown fixtures are inventoried.
  exclusionCoverage: "known_fixtures_only",
  sourceBatches: [{
    id: "dc3c0509-4eb4-4808-aedc-c426e5773d7d",
    sha256: "26c184c27fb8d86835fa1ca47df49c6e3e6dbc0f0a68fa46925fdd065191fcc2",
  }],
  imputedPurchases: [{
    batchId: "dc3c0509-4eb4-4808-aedc-c426e5773d7d",
    sheet: "Control de compras", rows: [154, 155, 156, 157, 158, 159],
  }],
};

const FIXTURE_IDS = {
  order: new Set(COMMERCIAL_EVIDENCE.excludedOrderIds),
  product: new Set(COMMERCIAL_EVIDENCE.excludedProductIds),
  category: new Set(COMMERCIAL_EVIDENCE.excludedCategoryIds),
};
/** Admin inboxes and filters hide the same reviewed fixtures the reports exclude. */
export function isKnownFixture(kind: keyof typeof FIXTURE_IDS, id: string) {
  return FIXTURE_IDS[kind].has(id);
}
