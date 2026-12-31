"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MAX_INSTALLMENTS } from "@/lib/products/commercial-pricing";
import { mercadoPagoCheckoutUrl, postMercadoPago } from "@/lib/payments/mercadopago-browser";
import styles from "@/app/checkout/checkout.module.css";

// Payment of a pending Mercado Pago order on its receipt. The order is confirmed only by the server after reading the
// payment from Mercado Pago (webhook or card payment response), never because the buyer returns to this page.
type Props = { orderId: string; mode: "contado" | "financiado"; total: number; /** Back from an approved Checkout Pro payment: wait for it instead of offering to pay again. */ confirming: boolean };
type BrickController = { unmount: () => void };
type MercadoPagoSdk = new (key: string, options: { locale: string }) => {
  bricks: () => { create: (name: string, container: string, settings: unknown) => Promise<BrickController> };
};
declare global { interface Window { MercadoPago?: MercadoPagoSdk } }

const SDK = "https://sdk.mercadopago.com/js/v2";
const FORM_TIMEOUT_MS = 15000;
const formErrorText = "No pudimos cargar el formulario de la tarjeta.";
const errorText = "No se pudo iniciar el pago. Revisá tu pedido o intentá nuevamente en unos minutos.";

function loadSdk(): Promise<MercadoPagoSdk> {
  if (window.MercadoPago) return Promise.resolve(window.MercadoPago);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SDK; script.async = true;
    script.onload = () => window.MercadoPago ? resolve(window.MercadoPago) : reject(new Error("sdk"));
    script.onerror = () => reject(new Error("sdk"));
    document.head.appendChild(script);
  });
}

// Server outcome of a card payment (lib/payments/mercadopago.ts SettlementOutcome) as the buyer reads it.
const outcomeText: Record<string, string> = {
  approved: "Pago aprobado. Actualizando tu pedido…",
  pending: "Tu pago está en proceso. Te confirmamos el pedido cuando Mercado Pago lo acredite; no vuelvas a pagar.",
  rejected: "El pago no fue aprobado. Podés intentar con otra tarjeta.",
  review: "Recibimos el pago y lo estamos revisando. Escribinos si tenés dudas; no vuelvas a pagar.",
};
// Refusals the buyer must read as such (the order changed since the page loaded); the receipt is re-read to show it.
const refusalText: Record<string, string> = {
  CHECKOUT_ALREADY_PAID: "Este pedido ya está pagado. No hace falta volver a pagar.",
  CHECKOUT_EXPIRED: "La reserva de este pedido venció y no se cobró nada.",
};

export function MercadoPagoPayment({ orderId, mode, total, confirming }: Props) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  // The card form is Mercado Pago's and may never load: the buyer sees it loading and, after a while, can retry.
  const [form, setForm] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [stoppedChecking, setStoppedChecking] = useState(false);
  const brick = useRef<BrickController | null>(null);
  const refuse = useCallback((failure: unknown) => {
    const refusal = failure instanceof Error ? refusalText[failure.message] : undefined;
    setError(refusal ?? errorText);
    if (refusal) router.refresh();
  }, [router]);

  // Returning from Checkout Pro, or a card payment still in process: the confirmation may arrive later by webhook.
  // Re-read the stored status for 2 minutes.
  const awaiting = mode === "contado" || status === outcomeText.pending;
  useEffect(() => {
    if (!awaiting) return;
    let left = 24;
    const timer = setInterval(() => { if (left-- <= 0) { clearInterval(timer); setStoppedChecking(true); } else router.refresh(); }, 5000);
    return () => clearInterval(timer);
  }, [awaiting, router]);

  useEffect(() => {
    if (mode !== "financiado") return;
    let cancelled = false;
    let ready = false;
    const fail = () => { if (!cancelled && !ready) setForm("failed"); };
    const timer = setTimeout(fail, FORM_TIMEOUT_MS);
    (async () => {
      try {
        const state = await fetch("/api/mercadopago/status", { cache: "no-store" }).then(r => r.json());
        if (!state?.enabled || !state.publicKey) throw new Error("disabled");
        const MercadoPago = await loadSdk();
        if (cancelled) return;
        const created = await new MercadoPago(state.publicKey, { locale: "es-AR" }).bricks().create("cardPayment", "mp-card-payment", {
          initialization: { amount: total },
          customization: {
            paymentMethods: { types: { included: ["credit_card"] }, minInstallments: 2, maxInstallments: MAX_INSTALLMENTS },
            visual: { style: { theme: "flat" } },
          },
          callbacks: {
            onReady: () => { if (cancelled) return; ready = true; clearTimeout(timer); setForm("ready"); },
            onError: () => { if (ready) setError(errorText); else fail(); },
            onSubmit: async (form: { token: string; installments: number; payment_method_id: string; payer: { email: string } }) => {
              setError(""); setStatus("Procesando el pago…");
              try {
                const result = await postMercadoPago("/api/mercadopago/card-payment", { orderId, token: form.token, installments: Number(form.installments),
                  paymentMethodId: form.payment_method_id, payerEmail: form.payer.email });
                setStatus(outcomeText[result.status] ?? outcomeText.review);
                router.refresh();
              } catch (failure) {
                setStatus("");
                refuse(failure);
              }
            },
          },
        });
        if (cancelled) created.unmount(); else brick.current = created;
      } catch { fail(); }
    })();
    return () => { cancelled = true; clearTimeout(timer); brick.current?.unmount(); brick.current = null; };
  }, [mode, orderId, total, router, refuse, attempt]);

  // Back from Checkout Pro with the browser button, the page may come back from the back-forward cache still saying
  // «Abriendo Mercado Pago…»: re-enable the button so the buyer can pay (the open link is reused, never a second charge).
  useEffect(() => {
    const reopen = (event: PageTransitionEvent) => { if (event.persisted) setBusy(false); };
    window.addEventListener("pageshow", reopen);
    return () => window.removeEventListener("pageshow", reopen);
  }, []);

  async function payContado() {
    setBusy(true); setError("");
    try { window.location.assign(await mercadoPagoCheckoutUrl(orderId)); }
    catch (failure) {
      setBusy(false);
      refuse(failure);
    }
  }

  return (
    <div className="grid gap-3">
      {confirming ? <>
        <p role="status" className={styles.info}>{stoppedChecking ? "La confirmación está demorando. No pagues de nuevo: escribinos y lo revisamos." : "Mercado Pago nos está confirmando el pago. Suele tardar unos segundos; no pagues de nuevo."}</p>
        <Link href={`/checkout/exito?order=${orderId}`} className={styles.back}>No llegué a pagar</Link>
      </> : mode === "contado" ? <>
        <button type="button" className={styles.primary} disabled={busy} onClick={payContado}>{busy ? "Abriendo Mercado Pago…" : "Pagar con Mercado Pago"}</button>
        <p className={styles.info}><strong>¿Ya pagaste?</strong> {stoppedChecking ? "No pagues de nuevo: actualizá la página o escribinos." : "Estamos consultando a Mercado Pago; no pagues de nuevo."}</p>
      </> : <>
        {form === "loading" ? <p role="status" className={styles.info}>Cargando el formulario de la tarjeta…</p> : null}
        {form === "failed" ? <><p role="alert" className={styles.alert}>{formErrorText}</p>
          <button type="button" className={styles.primary} onClick={() => { setForm("loading"); setAttempt(count => count + 1); }}>Reintentar</button></> : null}
        <div id="mp-card-payment" hidden={form === "failed"} aria-label="Pago con tarjeta de crédito en cuotas" />
      </>}
      {status ? <p role="status" className={styles.info}>{status}</p> : null}
      {error ? <p role="alert" className={styles.alert}>{error}</p> : null}
    </div>
  );
}
