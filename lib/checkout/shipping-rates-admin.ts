// Shipping costs edited by the owner in Pedidos web > Costos de envío (owner request 30/11/2026). They live in
// public.checkout_configuration.delivery_options next to the store pickup option, which this screen never touches.
// A carrier option is {method:"shipping", enabled, carrier, country:"AR", destinationRates:[{province, city?,
// postalCode?, fee, enabled, validUntil?}]}, exactly what get_checkout_shipping_quote reads. Anything else (unknown
// keys, legacy shipping options without destinationRates, repeated carriers) is reported and the screen refuses to
// save, so a save can never drop data it does not understand. The database re-validates everything on save.
import { parseMoneyInputCents } from "../money-input.ts";
import { ARGENTINA_PROVINCES } from "./argentina.ts";
import { carriers as SHIPPING_CARRIERS } from "./delivery-choice.ts";

export type ShippingCarrier = (typeof SHIPPING_CARRIERS)[number];
export type ShippingRateRow = { province: string; city?: string; postalCode?: string; fee: number; enabled: boolean; validUntil?: string };
export type CarrierOption = { method: "shipping"; enabled: boolean; carrier: ShippingCarrier; country: "AR"; destinationRates: ShippingRateRow[] };
export type ShippingRatesState = { carriers: CarrierOption[]; unsupported: string | null };
export type ShippingRateChange =
  | { kind: "carrier"; carrier: ShippingCarrier; enabled: boolean }
  | { kind: "rate"; carrier: ShippingCarrier; index: number | null; rate: ShippingRateRow }
  | { kind: "rateEnabled"; carrier: ShippingCarrier; index: number; enabled: boolean };

export const SHIPPING_FEE_MAX = 9999999;
export const SHIPPING_RATES_MAX = 500;
const OPTION_KEYS = ["method", "enabled", "carrier", "country", "destinationRates"];
const RATE_KEYS = ["province", "city", "postalCode", "fee", "enabled", "validUntil"];
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const optionalText = (value: unknown) => value === undefined || (typeof value === "string" && value.trim() === value && value.length >= 1 && value.length <= 300);

export function isShippingCarrier(value: unknown): value is ShippingCarrier {
  return SHIPPING_CARRIERS.some(carrier => carrier === value);
}

/** Same comparison as get_checkout_shipping_quote: city ignores case and outer spaces, the postal code every space. */
export function rateIdentity(rate: Pick<ShippingRateRow, "province" | "city" | "postalCode">) {
  return [rate.province, rate.city?.trim().toLowerCase() ?? "", rate.postalCode?.replaceAll(" ", "").toUpperCase() ?? ""].join("\u0000");
}

function feeIsValid(fee: unknown): fee is number {
  return typeof fee === "number" && Number.isFinite(fee) && fee >= 0 && fee <= SHIPPING_FEE_MAX && Math.round(fee * 100) / 100 === fee;
}

/** Reads the stored array. Non-shipping options (pickup) are left out: the database keeps them as they are. */
export function parseShippingRates(raw: unknown): ShippingRatesState {
  const unsupported = (reason: string): ShippingRatesState => ({ carriers: [], unsupported: reason });
  if (!Array.isArray(raw)) return unsupported("La configuración de entregas no es una lista.");
  const result: CarrierOption[] = [];
  for (const option of raw) {
    if (!record(option)) return unsupported("Hay una opción de entrega con un formato desconocido.");
    if (option.method !== "shipping") continue;
    if (!Array.isArray(option.destinationRates)) return unsupported("Hay un envío cargado con el formato anterior (sin tarifas por provincia).");
    if (Object.keys(option).some(key => !OPTION_KEYS.includes(key)) || typeof option.enabled !== "boolean" || option.country !== "AR" || !isShippingCarrier(option.carrier))
      return unsupported("Hay un transporte con datos que esta pantalla no reconoce.");
    if (result.some(existing => existing.carrier === option.carrier)) return unsupported(`${option.carrier} aparece repetido.`);
    const rates: ShippingRateRow[] = [];
    for (const rate of option.destinationRates) {
      if (!record(rate) || Object.keys(rate).some(key => !RATE_KEYS.includes(key)) || typeof rate.province !== "string" || typeof rate.enabled !== "boolean"
        || !feeIsValid(rate.fee) || !optionalText(rate.city) || !optionalText(rate.postalCode)
        || (rate.validUntil !== undefined && (typeof rate.validUntil !== "string" || !Number.isFinite(Date.parse(rate.validUntil)))))
        return unsupported(`Hay una tarifa de ${option.carrier} con datos que esta pantalla no reconoce.`);
      rates.push({ province: rate.province, ...(rate.city === undefined ? {} : { city: rate.city as string }), ...(rate.postalCode === undefined ? {} : { postalCode: rate.postalCode as string }),
        fee: rate.fee, enabled: rate.enabled, ...(rate.validUntil === undefined ? {} : { validUntil: rate.validUntil as string }) });
    }
    result.push({ method: "shipping", enabled: option.enabled, carrier: option.carrier, country: "AR", destinationRates: rates });
  }
  return { carriers: result, unsupported: null };
}

/** The validity date is a calendar day in Argentina; the rate stays valid until the end of that day. */
export function validUntilFromDate(date: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (day.getUTCFullYear() !== Number(match[1]) || day.getUTCMonth() !== Number(match[2]) - 1 || day.getUTCDate() !== Number(match[3])) return null;
  return `${date}T23:59:59-03:00`;
}

/** Calendar day (Argentina) of a stored validity, to prefill the date input. */
export function dateFromValidUntil(validUntil: string | undefined) {
  if (!validUntil || !Number.isFinite(Date.parse(validUntil))) return "";
  return new Date(Date.parse(validUntil) - 3 * 3600000).toISOString().slice(0, 10);
}

export type ShippingRateInput = { province: string; city: string; postalCode: string; fee: string; enabled: boolean; validUntil: string };
/** Form fields to a rate. Amounts use the admin money reading (15.000 / 15.000,50). Returns a message on error. */
export function parseShippingRateInput(input: ShippingRateInput): { rate: ShippingRateRow } | { error: string } {
  const province = ARGENTINA_PROVINCES.find(option => option === input.province);
  if (!province) return { error: "Elegí una provincia de la lista." };
  const city = input.city.trim(), postalCode = input.postalCode.trim();
  if (city.length > 300 || postalCode.length > 300) return { error: "La localidad y el código postal pueden tener hasta 300 caracteres." };
  const cents = parseMoneyInputCents(input.fee);
  if (cents === null) return { error: "Revisá el importe: usá solo números, con hasta 2 decimales (por ejemplo 12.500 o 12.500,50)." };
  const fee = Number(cents) / 100;
  if (fee > SHIPPING_FEE_MAX) return { error: "El importe es demasiado alto. Revisalo antes de guardar." };
  let validUntil: string | undefined;
  if (input.validUntil.trim()) {
    const value = validUntilFromDate(input.validUntil.trim());
    if (!value) return { error: "Revisá la fecha de vigencia." };
    validUntil = value;
  }
  return { rate: { province, ...(city ? { city } : {}), ...(postalCode ? { postalCode } : {}), fee, enabled: input.enabled, ...(validUntil ? { validUntil } : {}) } };
}

/** Whole-state rules, also enforced by the database. Returns the first problem in plain words, or null. */
export function validateShippingRates(carriers: CarrierOption[], now = Date.now()): string | null {
  if (carriers.length > SHIPPING_CARRIERS.length || new Set(carriers.map(option => option.carrier)).size !== carriers.length) return "Hay transportes repetidos.";
  for (const option of carriers) {
    if (!isShippingCarrier(option.carrier)) return "Elegí un transporte de la lista.";
    if (option.destinationRates.length > SHIPPING_RATES_MAX) return `${option.carrier} tiene demasiadas tarifas (máximo ${SHIPPING_RATES_MAX}).`;
    const seen = new Set<string>();
    for (const rate of option.destinationRates) {
      const place = [rate.city, rate.province].filter(Boolean).join(", ") + (rate.postalCode ? ` (CP ${rate.postalCode})` : "");
      if (!ARGENTINA_PROVINCES.some(province => province === rate.province)) return "Elegí una provincia de la lista.";
      if (!feeIsValid(rate.fee)) return `Revisá el importe de ${place}: tiene que ser 0 o más, con hasta 2 decimales.`;
      if (!optionalText(rate.city) || !optionalText(rate.postalCode)) return `Revisá la localidad o el código postal de ${place}.`;
      const key = rateIdentity(rate);
      if (seen.has(key)) return `${option.carrier} ya tiene una tarifa para ${place}. Editá la existente en lugar de cargar otra.`;
      seen.add(key);
      if (rate.validUntil !== undefined) {
        const until = Date.parse(rate.validUntil);
        if (!Number.isFinite(until)) return `Revisá la vigencia de ${place}.`;
        if (rate.enabled && until <= now) return `La vigencia de ${place} en ${option.carrier} ya pasó. Poné una fecha futura, dejala vacía o desactivá esa tarifa.`;
      }
    }
  }
  return null;
}

/** Applies one owner action. A carrier that is not configured yet is created inactive, so a half-loaded table is
 *  never offered to buyers until the owner turns the carrier on. Returns a message when the target does not exist. */
export function applyShippingRateChange(carriers: CarrierOption[], change: ShippingRateChange): { carriers: CarrierOption[] } | { error: string } {
  const next = carriers.map(option => ({ ...option, destinationRates: option.destinationRates.map(rate => ({ ...rate })) }));
  let option = next.find(item => item.carrier === change.carrier);
  if (!option) {
    if (change.kind === "rateEnabled" || (change.kind === "rate" && change.index !== null)) return { error: "Esa tarifa ya no existe. Recargá la página." };
    option = { method: "shipping", enabled: false, carrier: change.carrier, country: "AR", destinationRates: [] };
    next.push(option);
  }
  if (change.kind === "carrier") option.enabled = change.enabled;
  else if (change.kind === "rateEnabled" || change.index !== null) {
    const index = change.index as number;
    if (!Number.isSafeInteger(index) || index < 0 || index >= option.destinationRates.length) return { error: "Esa tarifa ya no existe. Recargá la página." };
    option.destinationRates[index] = change.kind === "rate" ? { ...change.rate } : { ...option.destinationRates[index], enabled: change.enabled };
  } else option.destinationRates.push({ ...change.rate });
  next.sort((a, b) => SHIPPING_CARRIERS.indexOf(a.carrier) - SHIPPING_CARRIERS.indexOf(b.carrier));
  return { carriers: next };
}

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 });
/** One line for the change history, in the owner's words. */
export function describeShippingRateChange(carriers: CarrierOption[], change: ShippingRateChange) {
  if (change.kind === "carrier") return `${change.carrier}: transporte ${change.enabled ? "activado" : "desactivado"}.`;
  const previous = carriers.find(option => option.carrier === change.carrier)?.destinationRates[change.index ?? -1];
  const rate = change.kind === "rate" ? change.rate : previous;
  const place = rate ? [rate.city, rate.province].filter(Boolean).join(", ") + (rate.postalCode ? ` (CP ${rate.postalCode})` : "") : "tarifa";
  if (change.kind === "rateEnabled") return `${change.carrier}: tarifa de ${place} ${change.enabled ? "activada" : "desactivada"}.`;
  if (change.index === null) return `${change.carrier}: tarifa nueva para ${place}, ${money.format(change.rate.fee)}.`;
  return `${change.carrier}: tarifa de ${place} editada${previous && previous.fee !== change.rate.fee ? ` (${money.format(previous.fee)} → ${money.format(change.rate.fee)})` : ""}.`;
}
