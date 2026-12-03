"use client";

import { useEffect, useState } from "react";
import { ProductImage } from "@/components/product-grid";
import { PerfumeNoteChips, type PerfumeNoteChip } from "@/components/perfume-note-chips";
import { nameWithoutBrand } from "@/lib/catalog/product-presentation";
import { cartAddedEvent, comboOfferPrice, COMBO_OFFER_PERCENT, useCartStore } from "@/store/cart-store";
import { formatExactPesos } from "@/lib/web-transfer-pricing";
import type { Product } from "@/types/product";
import styles from "@/app/checkout/checkout.module.css";

const pad = (value: number) => String(value).padStart(2, "0");

// «Combinalo con» (approved «Pago confirmado» mockup, 02/12/2026). The countdown reads the deadline stored with the
// offer; the server prices the unit again at checkout. Hidden once the offer expires.
export function CheckoutComboOffer({ offerId, expiresAt, product, notes = [] }: { offerId: string; expiresAt: string; product: Product; notes?: readonly PerfumeNoteChip[] }) {
  const addOffer = useCartStore(state => state.addOffer);
  const [left, setLeft] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "added" | "refused">("idle");
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);
  if (left === 0) return null;
  const cash = product.transferPrice as number;
  const offerPrice = comboOfferPrice(cash);
  const brand = product.attributes?.find(({ name }) => name === "Marca")?.value.trim();
  const title = nameWithoutBrand(product.familyName ?? product.name, brand);
  const units = left === null ? null : [Math.floor(left / 3600), Math.floor(left % 3600 / 60), left % 60];
  function add() {
    if (addOffer(product, { id: offerId, expiresAt })) { setStatus("added"); window.dispatchEvent(new Event(cartAddedEvent)); }
    else setStatus("refused");
  }
  return <section className={styles.offer} aria-labelledby="combinalo-con">
    <div className={styles.offerHead}><h2 id="combinalo-con">Combinalo con</h2><span>{COMBO_OFFER_PERCENT}% OFF</span></div>
    {/* Owner decision 03/12: the perfume card of «Los más elegidos», laid out sideways for this box. */}
    <a className={styles.offerProduct} href={`/producto/${product.slug}`}>
      <div className={styles.offerPhoto}><ProductImage compact product={product} /></div>
      <div className={styles.offerBody}>
        {brand ? <p className={styles.offerBrand}>{brand}</p> : null}
        <p className={styles.offerName}>{title}{product.variantLabel ? ` · ${product.variantLabel}` : ""}</p>
        {notes.length ? <PerfumeNoteChips notes={notes} /> : null}
        <p className={styles.offerList}><s><span className="sr-only">Precio de contado: </span>{formatExactPesos(cash)}</s></p>
        <div className={styles.offerPrice}>
          <p><span className="sr-only">Con {COMBO_OFFER_PERCENT}% OFF: </span>{formatExactPesos(offerPrice)}</p>
          <p>Con {COMBO_OFFER_PERCENT}% OFF.<strong>Ahorrás {formatExactPesos(cash - offerPrice)}.</strong></p>
        </div>
      </div>
    </a>
    <div className={styles.offerTimer}>
      <p>Termina en</p>
      <div role="timer" aria-live="off" aria-label={units ? `Termina en ${units[0]} horas y ${units[1]} minutos` : undefined}>
        {["horas", "min", "seg"].map((label, index) => <div key={label}>{index ? <span aria-hidden="true" className={styles.offerColon}>:</span> : null}<div><span>{units ? pad(units[index]) : "--"}</span><span>{label}</span></div></div>)}
      </div>
    </div>
    <button type="button" className={styles.offerButton} onClick={add} disabled={status === "added"}>{status === "added" ? "Agregado al carrito" : `Agregar con ${COMBO_OFFER_PERCENT}% OFF`}</button>
    {status === "refused" ? <p role="alert" className={styles.offerNote}>No pudimos sumarlo: ya tenés más de una unidad en el carrito o el producto se agotó.</p> : null}
    <p className={styles.offerNote}>Descuento sobre el precio de contado de este producto, válido 24 h desde la confirmación de tu pago y solo para tu cuenta.</p>
  </section>;
}
