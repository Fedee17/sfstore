import type { EvidencePolicy } from "./contracts.ts";

/** Reviewed identifiers only: no customers, auth users, credentials or private reports. */
export const COMMERCIAL_EVIDENCE: EvidencePolicy = {
  version: "2026-12-31-owner-review-v4",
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
    // Owner confirmation 31/12: the four web orders of 13/10 for the same amount, created within seven seconds, were tests.
    "439d58e5-25d9-46d8-b2f9-f2d1a996c423",
    "a7fbe88a-7f22-4ad6-b8ba-0c7c4a0cb8a5",
    "4c243082-a22d-491c-9c8d-2bb782e82ae6",
    "7d892db3-1676-41da-9ff6-0fa2ea34e231",
  ],
  // Owner confirmation 31/12: both «Auricular prueba» purchases of 17/09 were tests.
  excludedPurchaseIds: [
    "19ebeb4a-d9d3-4ad2-9f43-667efa881b99",
    "39c40afb-2f4b-4283-be3a-26cf496953d7",
  ],
  // Owner review 31/12: real sales added after the Excel import, so no batch row backs their date.
  confirmedDateOrderIds: [
    "1a661223-3bef-442e-a2ad-b89a90ca86d6", // Ignite V150, 23/11.
    "57573a27-5d73-42a7-b6d1-5835ba3fde9a", // Termo Stanley 1 L verde, 11/10.
  ],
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
