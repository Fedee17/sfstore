import { formatExactPesos } from "../web-transfer-pricing.ts";

// One admin money format: the store's exact amount rule, cents only when the amount has them and never «,00»
// (owner review 05/12), so costs and totals with real cents are never rounded away.
export function adminMoney(value: number | string): string {
  return formatExactPesos(Number(value));
}

export function adminMoneyFromCents(cents: number): string {
  return formatExactPesos(cents / 100);
}

/** Reports (Informes) and cost splits: whole pesos, rounded, so a total never shows stray cents. */
export function adminWholeMoneyFromCents(cents: number): string {
  return adminMoneyFromCents(Math.round(cents / 100) * 100);
}
