import "server-only";
import { requireAdminActionSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { applyShippingRateChange, describeShippingRateChange, parseShippingRates, validateShippingRates, type CarrierOption, type ShippingRateChange } from "@/lib/checkout/shipping-rates-admin";

export type ShippingRatesHistoryEntry = { created_at: string; summary: string };
export type CheckoutShippingRatesAdmin = { version: string; carriers: CarrierOption[]; unsupported: string | null; history: ShippingRatesHistoryEntry[]; checkedAt: number };

/** Failure whose message can be shown to the owner as is. Nothing was saved when it is thrown. */
export class ShippingRatesError extends Error {}

async function readCurrent() {
  const { data, error } = await getSupabaseAdminClient().rpc("get_checkout_shipping_rates_admin");
  if (error?.message === "CHECKOUT_NOT_CONFIGURED") throw new ShippingRatesError("La tienda online todavía no tiene una configuración de checkout activa. No se guardó nada.");
  if (error || !data || typeof data.version !== "string") throw new ShippingRatesError("No pudimos leer los costos de envío. Actualizá la página para reintentar; no se guardó nada.");
  return { version: data.version as string, ...parseShippingRates(data.deliveryOptions) };
}

export async function getCheckoutShippingRatesAdmin(): Promise<CheckoutShippingRatesAdmin> {
  await requireAdminActionSession();
  const [current, history] = await Promise.all([readCurrent(), getSupabaseAdminClient().from("checkout_audit").select("created_at,details")
    .eq("event", "shipping_rates_updated").order("created_at", { ascending: false }).limit(10)]);
  if (history.error) throw new ShippingRatesError("No pudimos leer el historial de cambios de envío.");
  return { ...current, checkedAt: Date.now(), history: (history.data ?? []).map(row => ({ created_at: row.created_at as string, summary: String((row.details as { summary?: unknown })?.summary ?? "Cambio de costos de envío") })) };
}

/** Applies one owner action on top of the version the screen showed. All or nothing. */
export async function saveCheckoutShippingRateChange(expectedVersion: string, change: ShippingRateChange) {
  const admin = await requireAdminActionSession();
  if (!/^[a-f0-9]{64}$/.test(expectedVersion)) throw new ShippingRatesError("Actualizá la página antes de guardar; no se guardó nada.");
  const current = await readCurrent();
  const conflict = "Los costos de envío cambiaron mientras editabas (por ejemplo, desde otra pestaña). No se guardó nada: actualizá la página y repetí el cambio.";
  if (current.version !== expectedVersion) throw new ShippingRatesError(conflict);
  if (current.unsupported) throw new ShippingRatesError(`${current.unsupported} Esta pantalla no puede guardar sin perder esos datos. No se guardó nada.`);
  const applied = applyShippingRateChange(current.carriers, change);
  if ("error" in applied) throw new ShippingRatesError(applied.error);
  const invalid = validateShippingRates(applied.carriers);
  if (invalid) throw new ShippingRatesError(`${invalid} No se guardó nada.`);
  const { data, error } = await getSupabaseAdminClient().rpc("update_checkout_shipping_rates", {
    p_admin_id: admin.id, p_expected_version: expectedVersion, p_shipping_options: applied.carriers, p_summary: describeShippingRateChange(current.carriers, change),
  });
  if (error?.message === "CHECKOUT_SHIPPING_RATES_CONFLICT") throw new ShippingRatesError(conflict);
  if (error?.message === "CHECKOUT_SHIPPING_RATES_INVALID") throw new ShippingRatesError("Revisá los datos: importe, provincia, vigencia futura y que no haya tarifas repetidas. No se guardó nada.");
  if (error || !data) throw new ShippingRatesError("No pudimos guardar el cambio. No se guardó nada; reintentá en un momento.");
  return data as { version: string };
}
