const MAX_CENTS = BigInt(999999999999); // NUMERIC(12,2), identical to existing storage.
const LIST_STEP = BigInt(10000); // $100.

export function parseAdminMoneyCents(value: string): bigint {
  const match = /^(\d{1,10})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error("Ingresá un importe no negativo con hasta dos decimales.");
  const cents = BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? "").padEnd(2, "0"));
  if (cents > MAX_CENTS) throw new Error("El importe supera el máximo permitido.");
  return cents;
}

/** An amount as the owner types it: optional "$", thousands dots ("38.200") and a decimal comma. */
export function parseAdminMoneyInput(value: string): bigint {
  const trimmed = value.trim().replace(/^\$\s*/, "");
  const grouped = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(trimmed);
  return parseAdminMoneyCents(grouped ? trimmed.replaceAll(".", "") : trimmed);
}

export function adminMoneyText(cents: bigint): string {
  if (cents < BigInt(0) || cents > MAX_CENTS) throw new Error("El importe supera el máximo permitido.");
  return String(cents / BigInt(100)) + "." + String(cents % BigInt(100)).padStart(2, "0");
}

export function calculateListFromSpecial(value: string) {
  const specialCents = parseAdminMoneyCents(value);
  if (specialCents === BigInt(0)) throw new Error("El precio especial debe ser mayor a cero para calcular la lista.");
  // special * 4 / 3 rounded up to $100 (owner decision 19/12/2026), in integer cents. The special is charged as
  // typed, never recalculated from the list: the form that applies this calculation also approves it.
  const divisor = BigInt(3) * LIST_STEP;
  const listText = adminMoneyText(((specialCents * BigInt(4) + divisor - BigInt(1)) / divisor) * LIST_STEP);
  const specialText = adminMoneyText(specialCents);
  return { listText, specialText, list: Number(listText), special: Number(specialText) };
}

export function assertCalculatedListPrice(list: number, special: number | null) {
  if (special === null) throw new Error("Completá el precio especial antes de aplicar el cálculo.");
  const expected = calculateListFromSpecial(String(special));
  if (list !== expected.list) throw new Error("El precio de lista cambió. Revisá y aplicá nuevamente el cálculo.");
}
