"use client";

import { useActionState, useState } from "react";
import { updateShippingRates, type ShippingRatesActionState } from "@/app/admin/checkout/actions";
import { ActionField, ActionStatus } from "@/components/admin/checkout-manual-forms";
import { checkoutDate, checkoutMoney } from "@/lib/admin/checkout-presentation";
import { ARGENTINA_PROVINCES } from "@/lib/checkout/argentina";
import { carriers as SHIPPING_CARRIERS } from "@/lib/checkout/delivery-choice";
import { dateFromValidUntil, type ShippingCarrier, type ShippingRateRow } from "@/lib/checkout/shipping-rates-admin";
import type { CheckoutShippingRatesAdmin } from "@/services/checkout-shipping-rates-admin";
import styles from "./checkout-admin.module.css";

type Props = CheckoutShippingRatesAdmin;
type Act = (form: FormData) => void;
const initial: ShippingRatesActionState = { ok: false, message: "" };
const place = (rate: ShippingRateRow) => [rate.city, rate.province].filter(Boolean).join(", ");

// Pedidos web > Costos de envío. Every button saves one change over the version shown; one shared state keeps the
// message next to the carrier that was changed and disables every button while a save is running.
export function ShippingRatesEditor({ version, carriers, unsupported, history, checkedAt }: Props) {
  const [state, action, pending] = useActionState(updateShippingRates, initial);
  const today = new Date(checkedAt - 3 * 3600000).toISOString().slice(0, 10);
  return <div className={styles.list}>
    <div className={styles.notice}>
      Cargá cuánto cobra cada transporte según la provincia. Si dejás vacías la localidad y el código postal, la tarifa vale para toda la provincia.
      Cuando un destino no tiene tarifa activa, el comprador puede pedir una cotización y la respondés en «Cotizaciones de envío». El retiro en el local no cambia.
    </div>
    {unsupported ? <p role="alert" className={styles.notice} data-tone="warning">{unsupported} Para no perder esos datos, esta pantalla no guarda cambios. Pedí ayuda técnica para pasarlos al formato nuevo.</p> : null}
    {SHIPPING_CARRIERS.map(carrier => {
      const option = carriers.find(item => item.carrier === carrier);
      const active = option?.destinationRates.filter(rate => rate.enabled && !(rate.validUntil && Date.parse(rate.validUntil) <= checkedAt)).length ?? 0;
      const locked = pending || !!unsupported;
      return <article key={carrier} className={styles.card} aria-labelledby={`carrier-${carrier}`}>
        <div className={styles.cardHead}>
          <div className={styles.identity}>
            <span className={styles.badge} data-tone={option?.enabled ? "success" : "warning"}>{!option ? "Sin configurar" : option.enabled ? "Activo" : "Apagado"}</span>
            <h2 id={`carrier-${carrier}`}>{carrier}</h2>
            <p className={styles.muted}>{active === 1 ? "1 tarifa activa" : `${active} tarifas activas`}</p>
          </div>
          <form action={action}>
            <Hidden version={version} carrier={carrier} kind="carrier" />
            <input type="hidden" name="enabled" value={option?.enabled ? "false" : "true"} />
            <button className={option?.enabled ? styles.danger : styles.secondary} disabled={locked}>{option?.enabled ? "Apagar transporte" : "Activar transporte"}</button>
          </form>
        </div>
        {state.carrier === carrier ? <ActionStatus state={state} /> : null}
        {option && !option.enabled && option.destinationRates.length ? <p className={styles.notice} data-tone="warning">Este transporte está apagado: los compradores no ven sus tarifas hasta que lo actives.</p> : null}
        {option?.destinationRates.length ? <ul className={styles.rates}>{option.destinationRates.map((rate, index) => {
          const expired = !!rate.validUntil && Date.parse(rate.validUntil) <= checkedAt;
          return <li key={`${version}-${index}`} className={styles.rate}>
            <div className={styles.rateHead}>
              <div className={styles.identity}>
                <strong>{place(rate)}{rate.postalCode ? ` · CP ${rate.postalCode}` : ""}</strong>
                <span className={styles.muted}>{!rate.city && !rate.postalCode ? "Toda la provincia" : "Solo este destino"} · {rate.validUntil ? `${expired ? "Venció" : "Vale hasta"} el ${checkoutDate(rate.validUntil)}` : "Sin vencimiento"}</span>
              </div>
              <div className={styles.amount}><span>Envío</span><strong>{checkoutMoney(rate.fee)}</strong></div>
            </div>
            <div className={styles.actions}>
              <span className={styles.badge} data-tone={rate.enabled && !expired ? "success" : undefined}>{!rate.enabled ? "Desactivada" : expired ? "Vencida" : "Activa"}</span>
              <form action={action}>
                <Hidden version={version} carrier={carrier} kind="rateEnabled" index={index} />
                <input type="hidden" name="enabled" value={rate.enabled ? "false" : "true"} />
                <button className={styles.secondary} disabled={locked}>{rate.enabled ? "Desactivar" : "Activar"}</button>
              </form>
            </div>
            <details className={styles.disclosure}><summary>Editar tarifa</summary>
              <RateForm action={action} pending={locked} version={version} carrier={carrier} index={index} rate={rate} today={today} />
            </details>
          </li>;
        })}</ul> : <p className={styles.muted}>Todavía no hay tarifas cargadas para {carrier}.</p>}
        <details className={styles.disclosure}><summary>Agregar tarifa</summary>
          <RateForm key={`${version}-new`} action={action} pending={locked} version={version} carrier={carrier} index={null} today={today} />
        </details>
      </article>;
    })}
    <section className={styles.panel} aria-labelledby="shipping-history">
      <h2 id="shipping-history" className="text-xl font-semibold">Últimos cambios</h2>
      {history.length ? <ol className={styles.history}>{history.map(entry => <li key={entry.created_at + entry.summary}>{checkoutDate(entry.created_at)}: {entry.summary}</li>)}</ol>
        : <p className={styles.muted}>Todavía no hay cambios guardados desde esta pantalla.</p>}
    </section>
  </div>;
}

function Hidden({ version, carrier, kind, index }: { version: string; carrier: ShippingCarrier; kind: string; index?: number }) {
  return <>
    <input type="hidden" name="version" value={version} />
    <input type="hidden" name="carrier" value={carrier} />
    <input type="hidden" name="kind" value={kind} />
    {index === undefined ? null : <input type="hidden" name="index" value={index} />}
  </>;
}

function RateForm({ action, pending, version, carrier, index, rate, today }: { action: Act; pending: boolean; version: string; carrier: ShippingCarrier; index: number | null; rate?: ShippingRateRow; today: string }) {
  const [province, setProvince] = useState(rate?.province ?? "");
  const [enabled, setEnabled] = useState(rate?.enabled ?? true);
  const id = `${carrier}-${index ?? "new"}`.replaceAll(" ", "-");
  return <form action={action} className={styles.form}>
    <Hidden version={version} carrier={carrier} kind="rate" index={index ?? undefined} />
    <div className={styles.fields}>
      <label htmlFor={`${id}-province`}>Provincia
        <select id={`${id}-province`} name="province" required value={province} onChange={event => setProvince(event.target.value)} disabled={pending}>
          <option value="" disabled>Elegí la provincia</option>
          {ARGENTINA_PROVINCES.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <ActionField label="Costo del envío en pesos" name="fee" inputMode="decimal" required placeholder="Ej.: 12.500 o 12.500,50" defaultValue={rate ? String(rate.fee).replace(".", ",") : ""} disabled={pending} />
      <ActionField label="Localidad (opcional)" name="city" maxLength={300} placeholder="Vacío = toda la provincia" defaultValue={rate?.city ?? ""} disabled={pending} />
      <ActionField label="Código postal (opcional)" name="postalCode" maxLength={300} placeholder="Vacío = cualquier código" defaultValue={rate?.postalCode ?? ""} disabled={pending} />
      <ActionField label="Vale hasta (opcional)" name="validUntil" type="date" min={today} defaultValue={dateFromValidUntil(rate?.validUntil)} disabled={pending} />
    </div>
    <label className={styles.check}><input type="checkbox" name="enabled" checked={enabled} onChange={event => setEnabled(event.target.checked)} disabled={pending} /><span>Tarifa activa: los compradores la ven al calcular el envío.</span></label>
    <p className={styles.muted}>Si cambiás el precio, quien ya había calculado el envío va a tener que calcularlo de nuevo antes de confirmar su pedido.</p>
    <button className={styles.button} disabled={pending}>{pending ? "Guardando..." : index === null ? "Agregar tarifa" : "Guardar cambios"}</button>
  </form>;
}
