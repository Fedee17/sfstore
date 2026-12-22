const MAX_CENTS = BigInt(999999999999); // NUMERIC(12,2), identical to existing storage.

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
