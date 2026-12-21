"use client";

import { useActionState, useState, type ReactNode } from "react";
import { updateShippingRates, type ShippingRatesActionState } from "@/app/admin/checkout/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { ActionField, ActionStatus } from "@/components/admin/checkout-manual-forms";
import { More } from "@/components/admin/consulta/reply-parts";
import { dangerButton, dangerNote, RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import { checkoutDate, checkoutMoney } from "@/lib/admin/checkout-presentation";
import { ARGENTINA_PROVINCES } from "@/lib/checkout/argentina";
import { SHIPPING_CARRIERS, type ShippingCarrier } from "@/lib/checkout/carriers";
import { dateFromValidUntil, type ShippingRateRow } from "@/lib/checkout/shipping-rates-admin";
import type { CheckoutShippingRatesAdmin } from "@/services/checkout-shipping-rates-admin";

type Props = CheckoutShippingRatesAdmin;
const initial: ShippingRatesActionState = { ok: false, message: "" };
const place = (rate: ShippingRateRow) => [rate.city, rate.province].filter(Boolean).join(", ") + (rate.postalCode ? ` · CP ${rate.postalCode}` : "");
const panelId = (carrier: ShippingCarrier, part: string | number) => `envio-${carrier}-${part}`.replaceAll(" ", "-");

// Pedidos > Costos de envío. Every button saves one change over the version shown; one shared state disables every
// button while a save is running. The panels carry the version in their key, so a saved change closes its panel.
export function ShippingRatesEditor({ version, carriers, unsupported, history, checkedAt }: Props) {
  const [state, action, pending] = useActionState(updateShippingRates, initial);
  const [sentFrom, setSentFrom] = useState("");
  const today = new Date(checkedAt - 3 * 3600000).toISOString().slice(0, 10);
  const locked = pending || !!unsupported;
  const sendFrom = (panel: string) => (form: FormData) => { setSentFrom(panel); action(form); };
  const failure = (panel: string) => state.message && !state.ok && sentFrom === panel ? <div className="mb-4"><ActionStatus state={state} /></div> : null;
  return <>
    {state.ok ? <div className="mt-5"><ActionStatus state={state} /></div> : null}
    {unsupported ? <p role="alert" className={dangerNote + " mt-5"}>{unsupported} Para no perder esos datos, esta pantalla no guarda cambios. Pedí ayuda técnica para pasarlos al formato nuevo.</p> : null}
    {SHIPPING_CARRIERS.map(carrier => {
      const option = carriers.find(item => item.carrier === carrier);
      const isExpired = (rate: ShippingRateRow) => !!rate.validUntil && Date.parse(rate.validUntil) <= checkedAt;
      const active = option?.destinationRates.filter(rate => rate.enabled && !isExpired(rate)).length ?? 0;
      const add = panelId(carrier, "nueva"), off = panelId(carrier, "apagar");
      const carrierForm = (enabled: boolean, panel: string) => <form action={sendFrom(panel)}>
        <Hidden version={version} carrier={carrier} kind="carrier" />
        <input type="hidden" name="enabled" value={String(enabled)} />
        <button className={enabled ? adminUi.secondary : dangerButton} disabled={locked}>{pending ? "Guardando..." : enabled ? "Activar transporte" : "Apagar transporte"}</button>
      </form>;
      return <section key={carrier} aria-labelledby={panelId(carrier, "titulo")} className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={panelId(carrier, "titulo")} className={adminUi.subtitle}>{carrier}{option?.enabled ? null : <span className={adminUi.tag + " ml-2 bg-sf-danger-soft text-sf-danger"}>{option ? "Apagado" : "Sin configurar"}</span>}</h2>
          <PanelButton panel={add} className={adminUi.primary}>Agregar tarifa</PanelButton>
        </div>
        {option && !option.enabled ? <div className={adminUi.note + " mt-4 grid gap-3"}><p>Este transporte está apagado: los compradores no ven sus tarifas hasta que lo actives. El retiro en el local no cambia.</p>{failure(carrier)}{carrierForm(true, carrier)}</div> : null}
        <p className="mt-3 text-sf-muted">{active === 1 ? "1 tarifa activa." : `${active} tarifas activas.`} Sin tarifa, el comprador pide cotización y la respondés en Pedidos.</p>
        {option?.destinationRates.length ? <ul className={adminUi.list + " mt-4"}>{option.destinationRates.map((rate, index) => <li key={`${version}-${index}`} className={rowItem}>
          <PanelButton panel={panelId(carrier, index)} className={rowClass}>
            <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{place(rate)}</span><span className="block text-[.9375rem] text-sf-muted">{!rate.city && !rate.postalCode ? "Toda la provincia" : "Sólo este destino"}{rate.validUntil ? `, ${isExpired(rate) ? "venció" : "vale hasta"} el ${checkoutDate(rate.validUntil)}` : ""}</span></span>
            <RowFigure amount={checkoutMoney(rate.fee)} detail={!rate.enabled ? "Desactivada" : isExpired(rate) ? "Vencida" : null} tone={rate.enabled ? "danger" : "warning"} />
          </PanelButton>
        </li>)}</ul> : <p className={adminUi.empty + " mt-4"}>Todavía no hay tarifas cargadas para {carrier}.</p>}
        {option?.enabled ? <More title="Más" className="mt-6"><PanelButton panel={off} className={dangerButton}>Apagar {carrier}</PanelButton></More> : null}
        {option?.destinationRates.map((rate, index) => {
          const panel = panelId(carrier, index);
          return <SidePanel key={`${version}-${index}`} id={panel} title={place(rate)} subtitle={carrier}>
            {failure(panel)}
            <RateForm action={sendFrom(panel)} pending={locked} version={version} carrier={carrier} index={index} rate={rate} today={today} expired={isExpired(rate)} />
            <form action={sendFrom(panel)} className="mt-5 border-t border-sf-border pt-5">
              <Hidden version={version} carrier={carrier} kind="rateEnabled" index={index} />
              <input type="hidden" name="enabled" value={rate.enabled ? "false" : "true"} />
              <button className={adminUi.secondary} disabled={locked}>{rate.enabled ? "Apagar esta tarifa" : "Activar esta tarifa"}</button>
            </form>
          </SidePanel>;
        })}
        <SidePanel key={`${version}-nueva`} id={add} title="Agregar tarifa" subtitle={carrier}>
          {failure(add)}
          <RateForm action={sendFrom(add)} pending={locked} version={version} carrier={carrier} index={null} today={today} />
        </SidePanel>
        {option?.enabled ? <SidePanel key={`${version}-apagar`} id={off} title={`Apagar ${carrier}`}>
          {failure(off)}
          <p className="mb-5">Los compradores dejan de ver sus tarifas hasta que lo actives. El retiro en el local no cambia.</p>
          {carrierForm(false, off)}
        </SidePanel> : null}
      </section>;
    })}
    <More title="Últimos cambios" hint={history.length ? undefined : "ninguno"} className="mt-8">
      {history.length ? <ol className="grid gap-2">{history.map(entry => <li key={entry.created_at + entry.summary}>{checkoutDate(entry.created_at)}: {entry.summary}</li>)}</ol>
        : <p className="text-sf-muted">Todavía no hay cambios guardados desde esta pantalla.</p>}
    </More>
  </>;
}

function Hidden({ version, carrier, kind, index }: { version: string; carrier: ShippingCarrier; kind: string; index?: number }) {
  return <>
    <input type="hidden" name="version" value={version} />
    <input type="hidden" name="carrier" value={carrier} />
    <input type="hidden" name="kind" value={kind} />
    {index === undefined ? null : <input type="hidden" name="index" value={index} />}
  </>;
}

function RateForm({ action, pending, version, carrier, index, rate, today, expired = false }: { action: (form: FormData) => void; pending: boolean; version: string; carrier: ShippingCarrier; index: number | null; rate?: ShippingRateRow; today: string; expired?: boolean }) {
  const [province, setProvince] = useState(rate?.province ?? "");
  const [enabled, setEnabled] = useState(true);
  return <form action={action} className="grid gap-4">
    <Hidden version={version} carrier={carrier} kind="rate" index={index ?? undefined} />
    {rate?.enabled ? <input type="hidden" name="enabled" value="on" /> : null}
    <label className="grid gap-1.5 text-[.9375rem] font-semibold">Provincia
      <select name="province" required value={province} onChange={event => setProvince(event.target.value)} disabled={pending} className={adminUi.field}>
        <option value="" disabled>Elegí la provincia</option>
        {ARGENTINA_PROVINCES.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>
    <ActionField label="Costo del envío en pesos" name="fee" inputMode="decimal" required placeholder="Ej.: 12.500" defaultValue={rate ? String(rate.fee).replace(".", ",") : ""} disabled={pending} />
    <OptionalFields title="Sólo para una localidad o código postal" open={Boolean(rate?.city || rate?.postalCode)}>
      <ActionField label="Localidad" name="city" maxLength={300} placeholder="Vacío: toda la provincia" defaultValue={rate?.city ?? ""} disabled={pending} />
      <ActionField label="Código postal" name="postalCode" maxLength={300} placeholder="Vacío: cualquier código" defaultValue={rate?.postalCode ?? ""} disabled={pending} />
    </OptionalFields>
    <OptionalFields title="Que venza" open={Boolean(rate?.validUntil)}>
      <ActionField label={expired ? "Vale hasta (ya venció)" : "Vale hasta"} name="validUntil" type="date" min={today} defaultValue={dateFromValidUntil(rate?.validUntil)} disabled={pending} />
    </OptionalFields>
    {rate ? null : <label className="flex min-h-11 cursor-pointer items-center gap-2.5"><input type="checkbox" name="enabled" checked={enabled} onChange={event => setEnabled(event.target.checked)} disabled={pending} className="size-5 accent-sf-olive" /><span>Los compradores ya la ven</span></label>}
    {rate ? <p className="text-[.9375rem] text-sf-muted">Si cambiás el precio, quien ya calculó el envío tiene que calcularlo de nuevo.</p> : null}
    <button className={adminUi.primary} disabled={pending}>{pending ? "Guardando..." : index === null ? "Guardar tarifa" : "Guardar cambios"}</button>
  </form>;
}

/** Filled values stay in sight: these fields only start closed while they are empty. */
function OptionalFields({ title, open, children }: { title: string; open: boolean; children: ReactNode }) {
  return <details open={open} className="border-t border-sf-border">
    <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-sf-olive focus-visible:outline-2 focus-visible:outline-sf-olive">{title}</summary>
    <div className="grid gap-4 pb-2">{children}</div>
  </details>;
}
