"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CatalogFrame } from "@/components/catalog/catalog-frame";
import { brand } from "@/lib/brand";
import { ARGENTINA_PROVINCES } from "@/lib/checkout/argentina";
import { deliveryChoiceHref, emptyShippingAddress, saveShippingDraft, useTypedShippingAddress, validateShippingAddress, type ShippingAddress, type ShippingAddressErrors } from "@/lib/checkout/delivery-choice";
import { normalizePostalCode } from "@/lib/checkout/postal-code-format";
import { useShippingFee } from "@/lib/checkout/shipping-fee";
import { useQuoterDestination } from "@/lib/checkout/quoter-destination";
import { useCartStore, useCartHydrated } from "@/store/cart-store";
import { formatExactPesos, getWebTransferSubtotal } from "@/lib/web-transfer-pricing";
import { freeShippingMissing } from "@/lib/checkout/free-shipping";
import { InstallmentsNotice } from "@/components/installments-notice";
import { FreeShippingProgress } from "@/components/free-shipping-progress";
import { CheckoutSummaryLines } from "../checkout-summary-lines";
import styles from "../checkout.module.css";

const arrow = <svg aria-hidden="true" className={styles.arrow} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 6 6 6-6 6" /></svg>;

/** Owner request 20/11: choose how to receive the order before the checkout form; shipping opens its address form right here. */
export default function DeliveryStepPage() {
  const router = useRouter();
  const { items, totalItems, subtotal } = useCartStore();
  const cartHydrated = useCartHydrated();
  const hasItems = cartHydrated && items.length > 0;
  const cashSubtotal = getWebTransferSubtotal(items);
  // Owner decision 10/12/2026: from $ 175.000 at the cash price, Andreani shipping is free.
  const freeShipping = freeShippingMissing(cashSubtotal) === 0;
  // Coming back through «Cambiar» or reloading: the form opens with what the buyer already typed in this tab.
  const draft = useTypedShippingAddress();
  // Otherwise the postal code and province quoted on a product page come prefilled.
  const remembered = useQuoterDestination();
  const [openChoice, setOpenChoice] = useState<boolean | undefined>(undefined);
  const shippingOpen = openChoice ?? draft !== null;
  const [edited, setEdited] = useState<ShippingAddress | null>(null);
  const address = edited ?? draft ?? (remembered ? { ...emptyShippingAddress, ...remembered } : emptyShippingAddress);
  // Mobile review 31/12: the shipping cost shows here as soon as the destination is known (quoted or typed).
  const postalCode = normalizePostalCode(address.postalCode);
  const shippingFee = useShippingFee(hasItems && !freeShipping ? postalCode : null, address.province);
  const [errors, setErrors] = useState<ShippingAddressErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  // Focus the first invalid field only after a submit attempt, never while the buyer is correcting one.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { if (attempt) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [attempt]);

  const update = <Field extends keyof ShippingAddress>(field: Field, value: ShippingAddress[Field]) => {
    const next = { ...address, [field]: value };
    setEdited(next);
    saveShippingDraft(next);
    setErrors(current => ({ ...current, [field]: undefined }));
  };
  const toggleShipping = (option: HTMLElement) => {
    setOpenChoice(!shippingOpen);
    // On phones the form opens below the screen: bring the option up so its fields are seen.
    if (!shippingOpen) requestAnimationFrame(() => {
      if ((formRef.current?.getBoundingClientRect().bottom ?? 0) > window.innerHeight) option.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateShippingAddress(address);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) { setAttempt(count => count + 1); return; }
    saveShippingDraft({ ...address, province: address.province.trim(), city: address.city.trim(), address: address.address.trim(), postalCode: address.postalCode.trim() });
    router.push(deliveryChoiceHref("shipping"));
  };
  const field = (name: Exclude<keyof ShippingAddress, "province">, label: string, autoComplete: string, placeholder?: string) => (
    <div className={styles.field}>
      <label htmlFor={`delivery-${name}`}>{label}</label>
      <input id={`delivery-${name}`} value={address[name]} autoComplete={autoComplete} placeholder={placeholder} maxLength={200} aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `delivery-error-${name}` : undefined} onChange={event => update(name, event.target.value)} />
      {errors[name] ? <span id={`delivery-error-${name}`} className={styles.error}>{errors[name]}</span> : null}
    </div>
  );

  return (
    <CatalogFrame>
      <div className={`mx-auto max-w-6xl px-5 py-6 sm:px-8 ${hasItems ? styles.layout : ""}`}>
        <section className={styles.step} aria-labelledby="delivery-title">
          <a className={styles.back} href="/carrito"><span aria-hidden="true">←&nbsp;</span>Volver al carrito</a>
          {!cartHydrated ? <div className={styles.loading} aria-busy="true"><h1 id="delivery-title" className="sr-only">Cargando tu carrito…</h1></div> : items.length === 0 ? (
            <div className={`${styles.panel} ${styles.empty}`}>
              <h1 id="delivery-title">Tu carrito está vacío</h1>
              <div>
                <a className={styles.primary} href="/perfumes">Ver perfumes</a>
                <a className={styles.secondary} href="/mates">Ver mates</a>
                <a className={styles.secondary} href="/accesorios">Ver accesorios</a>
              </div>
            </div>
          ) : (
            <>
              <div>
                <p className={styles.eyebrow}>Paso 1 de 2 · Entrega</p>
                <h1 id="delivery-title">¿Cómo querés recibir tu compra?</h1>
                <p className={styles.lead}>Elegí una opción para seguir.</p>
              </div>
              <div className={styles.options}>
                <a className={styles.option} href={deliveryChoiceHref("pickup")}>
                  <span className={styles.icon}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 10h16v10H4zM3 10l2-5h14l2 5M10 20v-5h4v5" /></svg></span>
                  <span>
                    <strong>Retiro en el local</strong>
                    <span data-free="">Sin cargo</span>
                    <span>{brand.address}. {brand.hours}.</span>
                  </span>
                  {arrow}
                </a>
                <button type="button" className={styles.option} aria-expanded={shippingOpen} aria-controls="delivery-shipping" data-selected={shippingOpen || undefined} onClick={event => toggleShipping(event.currentTarget)}>
                  <span className={styles.icon}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01" /></svg></span>
                  <span>
                    <strong>Envío a domicilio</strong>
                    {freeShipping ? <><span data-free="">Gratis con Andreani</span><span>Completá tu dirección para recibirlo.</span></> : shippingFee !== null ? <><span data-cost="">{formatExactPesos(shippingFee)} por Andreani</span><span>A {address.province}, CP {postalCode}.</span></> : <span>Completá tu dirección y calculamos el costo.</span>}
                  </span>
                  <svg aria-hidden="true" className={styles.chevron} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 9 6 6 6-6" /></svg>
                </button>
              </div>
              {shippingOpen ? (
                <form id="delivery-shipping" ref={formRef} className={styles.panel} onSubmit={submit} noValidate aria-label="Datos de envío">
                  <div className={styles.fields}>
                    <div className={styles.field}>
                      <label htmlFor="delivery-province">Provincia</label>
                      <select id="delivery-province" value={address.province} autoComplete="address-level1" aria-invalid={Boolean(errors.province)} aria-describedby={errors.province ? "delivery-error-province" : undefined} onChange={event => update("province", event.target.value)}>
                        <option value="">Seleccioná una provincia</option>
                        {ARGENTINA_PROVINCES.map(province => <option key={province} value={province}>{province}</option>)}
                      </select>
                      {errors.province ? <span id="delivery-error-province" className={styles.error}>{errors.province}</span> : null}
                    </div>
                    {field("city", "Localidad", "address-level2")}
                    {field("address", "Dirección", "street-address", "Calle, número, piso y depto.")}
                    {field("postalCode", "Código postal", "postal-code")}
                  </div>
                  <button type="submit" className={styles.primary}>Continuar</button>
                </form>
              ) : null}
            </>
          )}
        </section>
        {/* Owner request 01/12: the first step already shows what is being bought and how much it costs. */}
        {hasItems ? (
          <aside className={styles.panel} aria-label="Resumen del pedido">
            <div>
              <h2>Resumen</h2>
              <p className={`${styles.muted} mt-1`}>Precio de contado de los productos (1 pago con cualquier tarjeta).</p>
            </div>
            <CheckoutSummaryLines items={items} totalItems={totalItems} subtotal={subtotal}>
              {shippingOpen ? <div><span>Envío por Andreani</span><span>{freeShipping ? "Gratis" : shippingFee !== null ? formatExactPesos(shippingFee) : "A calcular"}</span></div> : null}
              <div className={styles.totalRow}><span>{!shippingOpen ? "Total con retiro en el local" : freeShipping || shippingFee !== null ? "Total con envío" : "Total sin el envío"}</span><span>{formatExactPesos(cashSubtotal + (shippingOpen ? shippingFee ?? 0 : 0))}</span></div>
            </CheckoutSummaryLines>
            <InstallmentsNotice listTotal={subtotal} />
            <FreeShippingProgress cashSubtotal={cashSubtotal} />
            {freeShipping || shippingFee !== null ? null : <p className={styles.muted}>Con envío a domicilio, el costo del envío se calcula en el paso siguiente.</p>}
          </aside>
        ) : null}
      </div>
    </CatalogFrame>
  );
}
