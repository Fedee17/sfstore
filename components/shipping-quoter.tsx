"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { brand } from "@/lib/brand";
import { rememberQuoterDestination, type QuoterResult } from "@/lib/checkout/postal-code";
import { normalizePostalCode } from "@/lib/checkout/postal-code-format";
import { notifyQuoterDestination, useQuoterDestination } from "@/lib/checkout/quoter-destination";
import { formatExactPesos } from "@/lib/web-transfer-pricing";
import styles from "./shipping-quoter.module.css";

const messages = {
  invalid: "Ingresá los 4 números de tu código postal.",
  unknown: "No encontramos ese código postal.",
  unavailable: "No pudimos calcular el envío. Probá de nuevo en un rato.",
};
type Outcome = { result: QuoterResult } | { error: keyof typeof messages };

async function requestQuote(postalCode: string, province?: string): Promise<Outcome> {
  try {
    const response = await fetch("/api/envio/cotizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postalCode, province }) });
    if (response.ok) return { result: await response.json() as QuoterResult };
    return { error: response.status === 404 ? "unknown" : response.status === 400 ? "invalid" : "unavailable" };
  } catch { return { error: "unavailable" }; }
}

const truck = <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17" cy="17.5" r="1.6" /></svg>;
const town = brand.location.addressLocality;

/** Owner decision 04/12/2026 (approved mockup «sólo Andreani»): the buyer types only the postal code and sees the
 *  Andreani price the checkout charges, next to the free store pickup. */
export function ShippingQuoter() {
  const id = useId();
  const remembered = useQuoterDestination();
  const [text, setText] = useState("");
  const [result, setResult] = useState<QuoterResult | null>(null);
  const [error, setError] = useState<keyof typeof messages | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const restored = useRef(false);

  const apply = (outcome: Outcome) => {
    setBusy(false);
    if ("error" in outcome) { setError(outcome.error); return; }
    setResult(outcome.result);
    if (outcome.result.status !== "choose_province") {
      rememberQuoterDestination({ postalCode: outcome.result.postalCode, province: outcome.result.province });
      notifyQuoterDestination();
    }
  };
  const quote = (postalCode: string, province?: string) => {
    setBusy(true);
    setError(null);
    void requestQuote(postalCode, province).then(apply);
  };

  // Another product already quoted on this device: open with that destination calculated.
  useEffect(() => {
    if (!remembered || restored.current) return;
    restored.current = true;
    void requestQuote(remembered.postalCode, remembered.province).then(apply);
  }, [remembered]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const postalCode = normalizePostalCode(text);
    if (!postalCode) { setError("invalid"); inputRef.current?.focus(); return; }
    quote(postalCode);
  };
  const change = () => {
    setText(result?.postalCode ?? text);
    setResult(null);
    setError(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return <section className={styles.quoter} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className={styles.title}>{truck}{result ? "Envío" : "Calculá el envío"}</h2>
    <div role="status" aria-live="polite" aria-atomic="true">
      {result ? <>
        <div className={styles.destination}>
          {result.status === "choose_province" ? <span>CP {result.postalCode} · ¿en qué provincia?</span>
            : <span>A <b>{result.province}</b> · CP {result.postalCode}</span>}
          <button type="button" className={styles.link} onClick={change}>Cambiar</button>
        </div>
        {result.status === "choose_province" ? <div className={styles.picks}>
          {result.provinces.map(province => <button key={province} type="button" className={styles.pick} disabled={busy} onClick={() => quote(result.postalCode, province)}>{province}</button>)}
        </div> : result.status === "available" ? <ul className={styles.options}>
          <li><span>Envío por Andreani</span><strong>{formatExactPesos(result.fee)}</strong></li>
          <li><span>Retiro en {town}<small>{brand.location.streetAddress} · {brand.hours.toLowerCase()}</small></span><strong className={styles.free}>Sin cargo</strong></li>
        </ul> : <>
          <p className={styles.note}>Te cotizamos el envío al hacer el pedido. Pagás recién cuando aceptás el total.</p>
          <p className={styles.pickup}>Retiro <b>sin cargo</b> en {town}.</p>
        </>}
        {error ? <p className={styles.error}>{messages[error]}</p> : null}
      </> : null}
    </div>
    {result ? null : <>
      <form className={styles.row} onSubmit={submit} noValidate>
        <label htmlFor={`${id}-cp`} className="sr-only">Código postal</label>
        <input ref={inputRef} id={`${id}-cp`} className={styles.input} inputMode="numeric" autoComplete="postal-code" maxLength={8} placeholder="Tu código postal"
          value={text} aria-invalid={error === "invalid" || error === "unknown"} aria-describedby={error ? `${id}-error` : undefined}
          onChange={event => { setText(event.target.value); setError(null); }} />
        <button type="submit" className={styles.button} disabled={busy}>{busy ? "Calculando…" : "Calcular"}</button>
      </form>
      {error ? <p id={`${id}-error`} className={styles.error} role="alert">{messages[error]}</p> : <p className={styles.pickup}>Retiro <b>sin cargo</b> en {town}.</p>}
    </>}
  </section>;
}
