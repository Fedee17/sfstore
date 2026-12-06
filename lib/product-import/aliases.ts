// Spreadsheet names that map to a different catalog slug; read by the historical import scripts.
export const PRODUCT_IMPORT_SLUG_ALIASES = Object.freeze({
  "bombillas-plana": "bombillas",
  "lattafa-qaed-al-fursan-untamed": "qaed-al-fursan-untamed",
} satisfies Readonly<Record<string, string>>);
