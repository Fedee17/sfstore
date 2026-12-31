// Consumer protection duties of an online store in Argentina.
// Res. SCI 424/2020: a «Botón de arrepentimiento» reachable from the home page, with no registration, and an
// identification code for the request. Ley 24.240 art. 34 / CCyC art. 1110: ten calendar days to withdraw.
// Res. 274/2021 art. 8: link to the Ventanilla Única Federal complaint form (this official address redirects to it).

export const WITHDRAWAL_DAYS = 10;
export const CONSUMER_COMPLAINTS_URL = "https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario";

// No I, O, 0 or 1, so the buyer can read the code aloud or copy it by hand without mistakes.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ARGENTINA_OFFSET_MS = -3 * 3600000;

/** «ARR-AAMMDD-XXXXXX»: the Argentina date of the request plus six random characters. */
export function createWithdrawalCode(now: Date, randomBytes: ArrayLike<number>) {
  if (randomBytes.length < 6) throw new Error("Faltan datos aleatorios para el código.");
  const day = new Date(now.getTime() + ARGENTINA_OFFSET_MS).toISOString().slice(2, 10).replaceAll("-", "");
  const suffix = Array.from({ length: 6 }, (_, index) => CODE_ALPHABET[randomBytes[index] % CODE_ALPHABET.length]).join("");
  return `ARR-${day}-${suffix}`;
}

export type WithdrawalRequest = { name: string; order: string; product: string; comment: string };
const clean = (value: string) => value.trim().replace(/\s+/g, " ");

/** Only the name is required: the regulation forbids asking for registration or any other step. */
export function validateWithdrawalRequest(input: WithdrawalRequest): { ok: true; value: WithdrawalRequest } | { ok: false; field: keyof WithdrawalRequest; error: string } {
  const value = { name: clean(input.name), order: clean(input.order), product: clean(input.product), comment: input.comment.trim() };
  if (value.name.length < 2 || value.name.length > 120) return { ok: false, field: "name", error: "Escribí tu nombre y apellido." };
  if (value.order.length > 40) return { ok: false, field: "order", error: "El número de pedido es demasiado largo." };
  if (value.product.length > 200) return { ok: false, field: "product", error: "El detalle del producto es demasiado largo." };
  if (value.comment.length > 500) return { ok: false, field: "comment", error: "El comentario puede tener hasta 500 caracteres." };
  return { ok: true, value };
}

export function buildWithdrawalMessage(code: string, request: WithdrawalRequest) {
  return [
    "Hola SFSTORE, uso el Botón de arrepentimiento para revocar mi compra.",
    `Código: ${code}`,
    `Nombre: ${request.name}`,
    request.order ? `Pedido: ${request.order}` : null,
    request.product ? `Producto: ${request.product}` : null,
    request.comment ? `Comentario: ${request.comment}` : null,
  ].filter(Boolean).join("\n");
}
