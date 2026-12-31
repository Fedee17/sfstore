/** 4 digits, or a full CPA (letter, 4 digits, 3 letters) reduced to its 4 digits. Anything else is null. */
export function normalizePostalCode(input: string): string | null {
  const value = input.trim();
  if (/^\d{4}$/.test(value)) return value;
  return /^[a-z]\d{4}[a-z]{3}$/i.test(value) ? value.slice(1, 5) : null;
}
