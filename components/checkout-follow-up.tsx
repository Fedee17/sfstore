import { brand } from "@/lib/brand";
import { carrierTrackingPage, followUpSteps, type CheckoutShipment } from "@/lib/checkout/shipment";
import styles from "@/app/checkout/checkout.module.css";

const stepDate = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const when = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? stepDate.format(new Date(value)).replace(", ", " · ") : null;

// «Seguí tu envío» (approved «Pago confirmado» mockup, 02/12/2026): real milestones of a paid web order. The carrier
// link appears once the store records the dispatch code: before that it looked like a button that did nothing (31/12).
export function CheckoutFollowUp({ pickup, carrier, paidAt, shipment }: { pickup: boolean; carrier: string | null; paidAt: string | null; shipment: CheckoutShipment | null }) {
  const steps = followUpSteps(paidAt, pickup, shipment);
  const lastDone = steps.map(step => step.done).lastIndexOf(true);
  const code = shipment?.tracking_code ?? null;
  const details = pickup ? steps.map(step => when(step.date)) : [
    when(paidAt),
    lastDone === 1 ? brand.delivery.dispatch : null,
    steps[2].done ? [when(steps[2].date), code ? `Código de seguimiento: ${code}` : null].filter(Boolean).join(" · ") : "Acá vas a ver el código de seguimiento.",
    when(steps[3].date),
  ];
  const page = pickup || !code ? null : carrierTrackingPage(carrier, code);
  return <section className={styles.paidCard} aria-labelledby="seguimiento-envio">
    <div className={styles.followHead}><h2 id="seguimiento-envio">{pickup ? "Seguí tu pedido" : "Seguí tu envío"}</h2>{!pickup && carrier ? <span>{carrier}</span> : null}</div>
    <ol className={styles.followSteps}>
      {steps.map((step, index) => {
        const state = index < lastDone || index === steps.length - 1 && step.done ? "done" : index === lastDone ? "current" : "pending";
        const detail = details[index];
        return <li key={step.label} data-state={state} aria-current={state === "current" ? "step" : undefined}>
          <span className={styles.followDot} aria-hidden="true">{state === "done" ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg> : state === "current" ? <span/> : null}</span>
          <div><p>{step.label}</p>{detail ? <p>{detail}</p> : null}</div>
        </li>;
      })}
    </ol>
    {page ? <a className={styles.followLink} href={page} target="_blank" rel="noopener noreferrer">Ver seguimiento en {carrier}<span className="sr-only"> (se abre en una pestaña nueva)</span></a> : null}
  </section>;
}
