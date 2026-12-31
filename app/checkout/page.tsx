"use client";
import { brand } from "@/lib/brand";

import { Suspense, useState, useRef, useEffect, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { formatExactPesos, getWebTransferSubtotal } from "@/lib/web-transfer-pricing";
import { CheckoutSummaryLines } from "./checkout-summary-lines";

import { ensureGuestCheckoutSession } from "@/lib/checkout/guest-client";
import { postShippingAction } from "@/lib/checkout/shipping-client";
import { ARGENTINA_PROVINCES, type ShippingQuote } from "@/lib/checkout/argentina";
import { CheckoutCaptcha } from "@/components/checkout-captcha";
import { checkoutRequestItems, clearCheckoutOperations, createOrderFromCheckout, getCheckoutOperationKey, quotationOperationStorageKey } from "@/services/orders";
import { useCartStore, useCartHydrated } from "@/store/cart-store";
import { AnalyticsView } from "@/components/analytics-view";
import { countFunnelStep, countOrderPlaced } from "@/lib/catalog/purchase-funnel-client";
import { analyticsItem, trackCreatedOrder } from "@/lib/analytics/client";
import { CatalogFrame } from "@/components/catalog/catalog-frame";
import styles from "./checkout.module.css";
import { CheckoutChoice, CheckoutPaymentChoice, checkoutRequestPayment, useMercadoPagoAvailable, type CheckoutPayment } from "@/components/checkout-payment-choice";
import { mercadoPagoCheckoutUrl } from "@/lib/payments/mercadopago-browser";
import { getWhatsAppUrl } from "@/lib/orders/workflow";
import { buildCheckoutWhatsAppUrl } from "@/lib/whatsapp";
import { clearShippingDraft, deliveryStepHref, parseDeliveryChoice, useShippingDraft, validateShippingAddress, type DeliveryMethod } from "@/lib/checkout/delivery-choice";
import { clearContactDraft, saveContactDraft, useContactDraft, type ContactDraft } from "@/lib/checkout/contact-draft";
import { savePaymentPreference, usePaymentPreference } from "@/lib/checkout/payment-preference";
import { saveOrderedCart } from "@/lib/checkout/ordered-cart";
import { SHIPPING_CARRIER } from "@/lib/checkout/carriers";
import { FREE_SHIPPING_QUOTE_KEY, freeShippingMissing } from "@/lib/checkout/free-shipping";
import { FreeShippingProgress } from "@/components/free-shipping-progress";

type CheckoutForm = ContactDraft & {
  deliveryMethod: DeliveryMethod;
  province: string;
  city: string;
  address: string;
  postalCode: string;
};




function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Owner decision 04/12/2026: always Mercado Pago, a manually quoted shipping included; while Mercado Pago is
  // unavailable the order goes by WhatsApp instead.
  const mercadoPago = useMercadoPagoAvailable();
  const mercadoPagoDown = mercadoPago.status === "unavailable";
  const [paymentChoice, setPaymentChoice] = useState<CheckoutPayment | null>(null);
  // Until the buyer picks here, the payment is the one chosen on the product page.
  const preferred: CheckoutPayment = usePaymentPreference() === "installments" ? "mp-cuotas" : "mp-contado";
  const wanted = paymentChoice ?? preferred;
  // Chosen in /checkout/entrega; without a valid value the form keeps both options (pickup preselected, as before).
  const chosenDelivery = parseDeliveryChoice(searchParams.get("entrega"));

  const { items, totalItems, subtotal, clearCart } = useCartStore();
  const cartHydrated = useCartHydrated();
  const [formState, setForm] = useState<Omit<CheckoutForm, keyof ContactDraft>>({
    deliveryMethod: chosenDelivery ?? "pickup",
    province: "",
    city: "",
    address: "",
    postalCode: "",
  });
  // Name, phone and email survive a reload of this tab.
  const savedContact = useContactDraft();
  const [editedContact, setEditedContact] = useState<ContactDraft | null>(null);
  const contact = editedContact ?? savedContact;
  const [errors, setErrors] = useState<Partial<Record<keyof CheckoutForm, string>>>(
    {},
  );
  const [captchaToken, setCaptchaToken] = useState<string>();
  const [shippingQuote, setShippingQuote] = useState<ShippingQuote|null>(null);
  const [chosenRateKey, setSelectedQuoteKey] = useState("");
  const [approvedTotal,setApprovedTotal] = useState<number|null>(null);
  const [quotationId, setQuotationId] = useState<string|null>(null);
  const [submitError, setSubmitError] = useState("");
  // Set once the order exists: the cart empties right before opening the receipt, and the empty-cart view must not flash.
  const [openingReceipt, setOpeningReceipt] = useState(false);
  // Before opening Mercado Pago the address becomes the receipt's: a page restored from the back-forward cache still
  // shows this checkout, so it reloads into the receipt (pay button and order status).
  useEffect(() => {
    const reloadReceipt = (event: PageTransitionEvent) => { if (event.persisted && window.location.pathname === "/checkout/exito") window.location.reload(); };
    window.addEventListener("pageshow", reloadReceipt);
    return () => window.removeEventListener("pageshow", reloadReceipt);
  }, []);
  // Shipping calculation and quotation errors are shown next to their buttons, not at the foot of the summary.
  const [shippingError, setShippingError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [calculating, setCalculating] = useState(false);
  // Address typed in /checkout/entrega (this tab only). Without a complete one the fields stay on screen.
  const shippingDraft = useShippingDraft();
  const stepAddress = chosenDelivery === "shipping" ? shippingDraft : null;
  const addressFromStep = stepAddress !== null;
  const form: CheckoutForm = { ...formState, ...contact, ...stepAddress };
  const feedbackRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (submitError) {
      const invalid=formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      (invalid??feedbackRef.current)?.focus();
    }
  }, [submitError,errors]);

  const shippingRequired = form.deliveryMethod === "shipping";
  // Owner decision 10/12/2026: from the free shipping amount (cash price) Andreani is free and needs no rate or quotation.
  const freeShipping = shippingRequired && freeShippingMissing(getWebTransferSubtotal(items)) === 0;
  // Only a quoted shipping needs the security check before the final button: «Calcular envío» starts the session.
  const quotesShipping = shippingRequired && !freeShipping;
  const selectedQuoteKey = freeShipping ? FREE_SHIPPING_QUOTE_KEY : chosenRateKey;
  // An approved quotation is the cash price plus shipping: one payment.
  const payment: CheckoutPayment = approvedTotal === null && (wanted !== "mp-cuotas" || mercadoPago.installments) ? wanted : "mp-contado";
  const paymentLabel = payment === "mp-cuotas" ? "Mercado Pago · Hasta 3 cuotas" : payment === "transferencia" ? "Transferencia" : "Mercado Pago · 1 pago";
  const productsTotal = payment === "mp-cuotas" ? subtotal : getWebTransferSubtotal(items);
  const shippingFee = shippingQuote?.rates.find(rate => rate.quoteKey === selectedQuoteKey)?.fee ?? 0;


  const whatsAppOrderUrl = (reason: "transferencia" | "mercadopago-no-disponible") => buildCheckoutWhatsAppUrl({ reason, items,
    fullName: form.fullName, phone: form.phone, email: form.email,
    delivery: { method: form.deliveryMethod, address: form.address.trim(), city: form.city.trim(), province: form.province, postalCode: form.postalCode.trim(), carrier: SHIPPING_CARRIER },
    shippingFee: selectedQuoteKey ? shippingFee : null });

  const choosePayment = (choice: CheckoutPayment) => {
    setPaymentChoice(choice);
    savePaymentPreference(choice === "mp-cuotas" ? "installments" : "cash");
  };

  const updateField = <Field extends keyof CheckoutForm>(
    field: Field,
    value: CheckoutForm[Field],
  ) => {
    if (submissionLock.current) return;
    if (field in contact) {
      const next = { ...contact, [field]: value };
      setEditedContact(next);
      saveContactDraft(next);
    } else setForm((currentForm) => ({ ...currentForm, [field]: value }));
    setErrors((currentErrors) => ({ ...currentErrors, [field]: undefined }));
    setSubmitError("");
    setShippingError("");
    // A rate depends only on the destination. Contact data invalidates it only when it came from a manual quotation (requested with that data).
    const destinationChanged = ["province","city","postalCode","deliveryMethod","address"].includes(field);
    if (destinationChanged || quotationId !== null || approvedTotal !== null) { setShippingQuote(null); setSelectedQuoteKey(""); }
    setQuotationId(null); setApprovedTotal(null);
  };

  const validateForm = () => {
    const nextErrors: Partial<Record<keyof CheckoutForm, string>> = {};

    if (!form.fullName.trim()) {
      nextErrors.fullName = "Ingresá tu nombre completo.";
    }

    if (!form.phone.trim()) {
      nextErrors.phone = "Ingresá un teléfono de contacto.";
    } else if (!getWhatsAppUrl(form.phone)) {
      nextErrors.phone = "Ingresá el teléfono con característica, sin 0 ni 15.";
    }

    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email)) {
      nextErrors.email = "Ingresá un email válido.";
    }

    if (shippingRequired) Object.assign(nextErrors, validateShippingAddress(form));

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setSubmitError("Revisá los datos indicados antes de preparar el pedido.");
    }
    return Object.keys(nextErrors).length === 0;
  };

  const submissionLock = useRef(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (mercadoPago.status !== "enabled" || submissionLock.current || !validateForm()) {
      return;
    }

    if (shippingRequired && !selectedQuoteKey) { setSubmitError("Calculá el envío y elegí una tarifa válida, o solicitá una cotización antes de preparar el pedido."); return; }
    // Owner request 10/12/2026: a transfer order goes by WhatsApp with the buyer's data, where the store sends the bank
    // details; no web order or stock reservation is created, so the cart stays as it is.
    if (payment === "transferencia") { countOrderPlaced("whatsapp"); window.open(whatsAppOrderUrl("transferencia"), "_blank", "noopener,noreferrer"); return; }
    submissionLock.current = true;
    setIsSubmitting(true);
    setSubmitError("");

    try {
      await ensureGuestCheckoutSession(captchaToken);
      const createdOrder = await createOrderFromCheckout({
        customer: {
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
        },
        shipping: {
          method: form.deliveryMethod,
          province: shippingRequired ? form.province.trim() : undefined,
          city: shippingRequired ? form.city.trim() : undefined,
          address: shippingRequired ? form.address.trim() : undefined,
          postalCode: shippingRequired ? form.postalCode.trim() : undefined,
          carrier: freeShipping ? SHIPPING_CARRIER : shippingRequired ? shippingQuote?.rates.find(rate=>rate.quoteKey===selectedQuoteKey)?.carrier : undefined,
          quoteKey: shippingRequired ? selectedQuoteKey : undefined,
        },
        ...checkoutRequestPayment(payment),
        items,
      });

      void trackCreatedOrder(createdOrder.id, createdOrder.total);
      countOrderPlaced("web");
      saveOrderedCart(createdOrder.id, items);
      setOpeningReceipt(true);
      clearCart();
      clearShippingDraft();
      clearContactDraft();
      clearCheckoutOperations();
      const receipt = `/checkout/exito?order=${createdOrder.id}`;
      // Owner request 02/12: «Continuar al pago con Mercado Pago» confirms the order and goes straight to Mercado Pago.
      // If the link fails, the receipt shows the pay button and the reason; the order is never created twice.
      if (payment === "mp-contado") {
        try {
          const url = await mercadoPagoCheckoutUrl(createdOrder.id);
          // Back from Mercado Pago lands on the receipt, never on this checkout with its cart already emptied.
          window.history.replaceState(null, "", receipt);
          window.location.assign(url);
          return;
        } catch {}
      }
      router.push(receipt);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "No se pudo preparar el pedido. Intentalo nuevamente.",
      );
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  };

  const calculateShipping = async () => {
    if (submissionLock.current) return;
    // The rate depends on the destination only: the street may still be missing.
    const { province, city, postalCode } = validateShippingAddress(form);
    if (province || city || postalCode) {
      setErrors(current => ({ ...current, province, city, postalCode }));
      setShippingError("Completá la provincia, la localidad y el código postal para calcular el envío.");
      return;
    }
    submissionLock.current = true; setIsSubmitting(true); setCalculating(true); setSubmitError(""); setShippingError(""); setShippingQuote(null); setSelectedQuoteKey(""); setApprovedTotal(null);
    try {
      await ensureGuestCheckoutSession(captchaToken);
      const result = await postShippingAction<ShippingQuote>("/api/checkout/shipping", { province:form.province,city:form.city.trim(),postalCode:form.postalCode.trim() }, "No pudimos calcular el envío. Probá de nuevo en un momento o consultanos por WhatsApp.");
      const rates = result.rates.filter(rate=>rate.carrier===SHIPPING_CARRIER);
      setShippingQuote({...result,rates,status:rates.length?"available":"quotation_required"});
      countFunnelStep("quote");
      // A single rate leaves nothing to choose: preselect it (the buyer still confirms with the final button).
      if (rates.length === 1) setSelectedQuoteKey(rates[0].quoteKey);
    } catch (error) { setShippingError(error instanceof Error ? error.message : "No pudimos calcular el envío."); }
    finally { submissionLock.current = false; setIsSubmitting(false); setCalculating(false); }
  };
  const requestQuotation = async () => {
    if (submissionLock.current || !validateForm()) return;
    submissionLock.current = true; setIsSubmitting(true); setSubmitError(""); setShippingError("");
    try {
      await ensureGuestCheckoutSession(captchaToken);
      const request = { customer:{fullName:form.fullName.trim(),phone:form.phone.trim(),email:form.email.trim()||undefined},shipping:{method:"shipping",carrier:SHIPPING_CARRIER,province:form.province,city:form.city.trim(),postalCode:form.postalCode.trim(),address:form.address.trim()},paymentMethod:"mercadopago",priceMode:"contado",items:checkoutRequestItems(items) };
      const operationKey = await getCheckoutOperationKey(request,quotationOperationStorageKey);
      const result = await postShippingAction<{ id: string }>("/api/checkout/quotation", {...request,operationKey}, "No pudimos pedir la cotización. Probá de nuevo en un momento o consultanos por WhatsApp.");
      setQuotationId(result.id);
    } catch (error) { setShippingError(error instanceof Error ? error.message : "No se pudo solicitar la cotización."); }
    finally { submissionLock.current = false;setIsSubmitting(false); }
  };

  const refreshQuotation = async () => {
    if (!quotationId || submissionLock.current) return;
    submissionLock.current=true;setIsSubmitting(true);setSubmitError("");setShippingError("");
    try {
      const response=await fetch("/api/checkout/quotation?id="+encodeURIComponent(quotationId),{cache:"no-store"});const data=await response.json();
      if(!response.ok)throw new Error("No se pudo consultar la cotización. Conservá esta sesión.");
      if(data.status==="resolved"&&!data.accepted_order_id&&Date.parse(data.valid_until)<=Date.now()){
        setQuotationId(null);setApprovedTotal(null);setSelectedQuoteKey("");setShippingQuote({country:"AR",status:"quotation_required",rates:[]});sessionStorage.removeItem(quotationOperationStorageKey);setShippingError("La cotización venció. Solicitá una nueva.");return;
      }
      if(data.status!=="resolved"||data.accepted_order_id||!data.quote_key){setShippingError("La cotización todavía no está disponible para aceptar. Consultá al local.");return;}
      setShippingQuote({country:"AR",status:"available",rates:[{carrier:data.quoted_carrier,fee:Number(data.shipping_fee),quoteKey:data.quote_key}]});setSelectedQuoteKey(data.quote_key);setApprovedTotal(Number(data.quoted_total));
    }catch(error){setShippingError(error instanceof Error?error.message:"No se pudo consultar la cotización.");}finally{submissionLock.current=false;setIsSubmitting(false);}
  };
  // Text inputs share one markup: label, field, inline error tied by aria-describedby.
  const textField = (name: "fullName" | "phone" | "email" | "city" | "address" | "postalCode", label: string, extra: { type?: string; placeholder?: string; autoComplete?: string; className?: string; hint?: string } = {}) => (
    <div className={`${styles.field} ${extra.className ?? ""}`}>
      <label htmlFor={`checkout-${name}`}>{label}</label>
      <input
        type={extra.type} id={`checkout-${name}`} aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `error-${name}` : extra.hint ? `hint-${name}` : undefined} value={form[name]}
        autoComplete={extra.autoComplete} placeholder={extra.placeholder}
        onChange={(event) => updateField(name, event.target.value)}
      />
      {errors[name] ? <span id={`error-${name}`} className={styles.error}>{errors[name]}</span> : extra.hint ? <span id={`hint-${name}`} className={styles.fieldHint}>{extra.hint}</span> : null}
    </div>
  );
  return (
    <CatalogFrame>
      <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
        <section className={styles.checkout} aria-labelledby="checkout-title">
          {items.length > 0 ? <AnalyticsView event="begin_checkout" identity="checkout" params={{ items: items.map(analyticsItem).filter(Boolean) }} /> : null}
          <a href="/carrito" className={styles.back}><span aria-hidden="true">←&nbsp;</span>Volver al carrito</a>

          <div className={styles.header}>
            {/* Owner request 01/12: once the delivery was chosen in its own step, this one only asks for the buyer's data. */}
            <p className={styles.eyebrow}>{chosenDelivery ? "Paso 2 de 2 · Tus datos" : "Finalizar compra"}</p>
            <h1 id="checkout-title">Prepará tu pedido</h1>
            <p className={styles.lead}>{chosenDelivery ? "Completá tus datos para preparar el pedido." : "Completá tus datos y elegí cómo recibir tu compra."}</p>
          </div>

          {!cartHydrated || openingReceipt ? <div className={styles.loading} aria-busy="true"><span className="sr-only">{openingReceipt ? payment === "mp-contado" ? "Abriendo Mercado Pago…" : "Abriendo tu pedido…" : "Cargando tu carrito…"}</span></div> : items.length === 0 ? (
            <div className={`${styles.panel} ${styles.empty}`}>
              <h2>No hay productos para finalizar</h2>
              <p>Sumá productos al carrito antes de preparar el pedido.</p>
              <div>
                <a href="/perfumes" className={styles.primary}>Ver perfumes</a>
                <a href="/mates" className={styles.secondary}>Ver mates</a>
              </div>
            </div>
          ) : (
            <form ref={formRef}
              onSubmit={handleSubmit}
              onInvalid={(event) => {
                event.preventDefault();
                validateForm();
              }}
              className={styles.layout}
            >
              <div className={styles.column}>
                <section className={styles.panel}>
                  <div>
                    <h2>Tus datos</h2>
                    <p className={`${styles.muted} mt-1`}>Sin registro ni contraseña.</p>
                  </div>
                  <div className={styles.fields}>
                    {textField("fullName", "Nombre completo", { placeholder: "Tu nombre y apellido", autoComplete: "name", className: styles.wide })}
                    {textField("phone", "Teléfono", { type: "tel", placeholder: "3564…", autoComplete: "tel", hint: "Te avisamos por WhatsApp." })}
                    {textField("email", "Email (opcional)", { type: "email", placeholder: "tu@email.com", autoComplete: "email" })}
                  </div>
                </section>

                <section className={styles.panel}>
                  <h2>{chosenDelivery ? "Entrega elegida" : "Tipo de entrega"}</h2>
                  {chosenDelivery ? (
                    <div className={styles.chosen}>
                      <p>
                        <strong>{chosenDelivery === "pickup" ? "Retiro en el local · Sin cargo" : "Envío a domicilio"}</strong>
                        {chosenDelivery === "pickup" ? <>{brand.address}. {brand.hours}. {brand.delivery.pickup}</> : addressFromStep ? <>{form.address}, {form.city}, {form.province} ({form.postalCode}). Envío por {SHIPPING_CARRIER}.</> : "Completá la dirección para calcular el envío."}
                      </p>
                      <a href={deliveryStepHref} className={styles.back}>Cambiar</a>
                    </div>
                  ) : (
                    <div className={styles.legacyOptions}>
                      <CheckoutChoice title="Retiro en el local" selected={form.deliveryMethod === "pickup"} onSelect={() => updateField("deliveryMethod", "pickup")}
                        highlight="Sin cargo" detail={<>{brand.address}. {brand.hours}.</>} note={brand.delivery.pickup} />
                      <CheckoutChoice title="Envío a domicilio" selected={form.deliveryMethod === "shipping"} onSelect={() => updateField("deliveryMethod", "shipping")}
                        highlight="Costo según tu dirección" detail={`Por Andreani. ${brand.delivery.dispatch}`} note={brand.delivery.transit} />
                    </div>
                  )}

                  {shippingRequired ? (
                    <div className="grid gap-4">
                      {addressFromStep ? null : (
                        <div className={styles.fields}>
                          <div className={styles.field}>
                            <label htmlFor="checkout-province">Provincia</label>
                            <select aria-label="Provincia" id="checkout-province" autoComplete="address-level1" aria-invalid={Boolean(errors.province)} aria-describedby={errors.province ? "error-province" : undefined} value={form.province} onChange={event => updateField("province", event.target.value)}>
                              <option value="">Seleccioná una provincia</option>
                              {ARGENTINA_PROVINCES.map(province => <option key={province} value={province}>{province}</option>)}
                            </select>
                            {errors.province ? <span id="error-province" className={styles.error}>{errors.province}</span> : null}
                          </div>
                          {textField("city", "Localidad", { autoComplete: "address-level2" })}
                          {textField("address", "Dirección", { autoComplete: "street-address", placeholder: "Calle, número, piso y depto." })}
                          {textField("postalCode", "Código postal", { autoComplete: "postal-code" })}
                        </div>
                      )}
                      <FreeShippingProgress cashSubtotal={getWebTransferSubtotal(items)} />
                      {freeShipping ? null : <>
                      <p className={styles.muted}>El costo del envío depende del destino. Lo calculamos con las tarifas del local.</p>
                      <CheckoutCaptcha onToken={setCaptchaToken} />
                      <button type="button" disabled={isSubmitting} onClick={calculateShipping} className={styles.secondary}>{calculating ? "Calculando…" : "Calcular envío"}</button>
                      {shippingError ? <p role="alert" className={styles.alert}>{shippingError}</p> : null}
                      {shippingQuote?.status === "available" ? <label className={styles.field}><span>Tarifa disponible</span>
                        <select aria-label="Tarifa disponible" value={selectedQuoteKey} onChange={event => setSelectedQuoteKey(event.target.value)}>
                          <option value="">Elegí una tarifa</option>
                          {shippingQuote.rates.map(rate => <option key={rate.quoteKey} value={rate.quoteKey}>{rate.carrier} · {formatExactPesos(rate.fee)}</option>)}
                        </select>
                      </label> : null}
                      {shippingQuote?.status === "quotation_required" ? <div className="grid gap-3"><p className={styles.info}>No hay tarifa aprobada para este destino. Solicitá una cotización: no se confirma un pedido ni se reserva stock hasta aceptar el total definitivo.</p>
                        <button type="button" disabled={isSubmitting || !!quotationId || mercadoPago.status !== "enabled"} onClick={requestQuotation} className={styles.secondary}>Solicitar cotización</button>
                      </div> : null}
                      {approvedTotal !== null ? <p role="status" className={styles.info}>Cotización aprobada: productos a precio de contado y envío, en 1 pago con Mercado Pago. Al aceptar se verifican de nuevo la disponibilidad y el precio.</p> : null}
                      {quotationId ? <div className="grid gap-3"><button type="button" disabled={isSubmitting} onClick={refreshQuotation} className={styles.secondary}>Consultar cotización del local</button><p role="status" className={styles.info}>Solicitud registrada: {quotationId}. El local revisará el transporte elegido y comunicará el costo. No es un pedido confirmado ni una reserva.</p></div> : null}
                      </>}
                    </div>
                  ) : null}
                </section>

                {mercadoPago.status === "enabled" && approvedTotal === null && !(shippingRequired && !selectedQuoteKey) ? (
                  <CheckoutPaymentChoice value={payment} onChange={choosePayment} cashTotal={getWebTransferSubtotal(items)} listTotal={subtotal} shipping={shippingFee} installments={mercadoPago.installments} disabled={isSubmitting} />
                ) : null}

                {mercadoPagoDown ? null : (
                  <section className={styles.panel}>
                    <h2>Cómo sigue tu compra</h2>
                    {payment === "transferencia" ? <ol className={styles.steps}><li><strong>Nos mandás el pedido por WhatsApp</strong>Con los productos, la entrega y tus datos.</li><li><strong>Te pasamos los datos para transferir</strong>El total es el precio de contado.</li><li><strong>Listo</strong>Confirmamos el pedido cuando recibimos la transferencia.</li></ol> : <ol className={styles.steps}><li><strong>Confirmamos tu pedido</strong>Verificamos precios y disponibilidad y reservamos el stock{payment === "mp-contado" ? "; enseguida te llevamos a Mercado Pago" : ""}.</li><li><strong>Pagás en Mercado Pago</strong>{payment === "mp-cuotas" ? "Con tarjeta de crédito, hasta 3 cuotas." : "En un pago, con dinero en cuenta o cualquier tarjeta."}</li><li><strong>Listo</strong>El pedido se confirma cuando Mercado Pago acredita el pago.</li></ol>}
                  </section>
                )}
              </div>

              <aside className={styles.panel} aria-label="Resumen del pedido">
                <div>
                  <h2>Resumen</h2>
                  <p className={`${styles.muted} mt-1`}>{mercadoPagoDown ? "Precio de contado de los productos." : payment === "mp-cuotas" ? "Mercado Pago en cuotas: precio de lista de los productos." : payment === "transferencia" ? "Transferencia: precio de contado de los productos." : "Mercado Pago en un pago: precio de contado de los productos."}</p>
                </div>
                <CheckoutSummaryLines items={items} totalItems={totalItems} subtotal={subtotal} listPrices={payment === "mp-cuotas"}>
                  {shippingRequired ? <div><span>Envío por {SHIPPING_CARRIER}</span><span>{freeShipping ? "Gratis" : selectedQuoteKey ? formatExactPesos(shippingFee) : "A calcular"}</span></div> : null}
                  <div className={styles.totalRow}>
                    <span>{shippingRequired ? "Total con envío" : "Total con retiro en el local"}</span>
                    <span data-pending={(shippingRequired && !selectedQuoteKey) || undefined}>{shippingRequired && !selectedQuoteKey ? "Falta calcular el envío" : approvedTotal !== null ? formatExactPesos(approvedTotal) : formatExactPesos(Math.round((productsTotal + shippingFee)*100)/100)}</span>
                  </div>
                  {mercadoPagoDown ? null : <div><span>Pago</span><span>{paymentLabel}</span></div>}
                </CheckoutSummaryLines>
                <p className={styles.deliveryTerm}>{shippingRequired ? `${brand.delivery.dispatch} ${brand.delivery.transit}` : brand.delivery.pickup}</p>

                {/* An order sent by WhatsApp creates nothing on the site, so it needs no security check. */}
                {quotesShipping || mercadoPagoDown || payment === "transferencia" ? null : <CheckoutCaptcha onToken={setCaptchaToken} />}
                {submitError ? (
                  <div id="checkout-feedback" ref={feedbackRef} role="alert" tabIndex={-1} className={styles.alert}>
                    {submitError}
                  </div>
                ) : null}
                {mercadoPagoDown ? <>
                  <p role="alert" className={styles.alert}>Mercado Pago no está disponible en este momento. Enviános el pedido por WhatsApp.</p>
                  <a className={styles.primary} target="_blank" rel="noopener noreferrer" onClick={() => countOrderPlaced("whatsapp")} href={whatsAppOrderUrl("mercadopago-no-disponible")}>Enviar pedido por WhatsApp</a>
                </> : <>
                  <button
                    type="submit"
                    aria-describedby={submitError ? "checkout-feedback" : undefined}
                    disabled={isSubmitting || mercadoPago.status !== "enabled" || (shippingRequired && !selectedQuoteKey)}
                    className={styles.primary}
                  >
                    {isSubmitting ? "Preparando pedido…" : payment === "transferencia" ? "Enviar pedido por WhatsApp" : approvedTotal !== null ? "Aceptar total y pagar con Mercado Pago" : "Continuar al pago con Mercado Pago"}
                  </button>
                  {shippingRequired && !selectedQuoteKey ? <p className={styles.muted}>Para continuar, calculá el envío y elegí una tarifa.</p> : null}
                </>}
              </aside>
            </form>
          )}
        </section>
      </div>
    </CatalogFrame>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<CatalogFrame>{null}</CatalogFrame>}>
      <CheckoutContent />
    </Suspense>
  );
}
