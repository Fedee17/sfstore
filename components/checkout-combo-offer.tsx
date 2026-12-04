"use client";

import { useEffect, useState } from "react";
import { CartDrawer } from "@/components/cart-drawer";
import { ProductImage } from "@/components/product-grid";
import { PerfumeNoteChips, type PerfumeNoteChip } from "@/components/perfume-note-chips";
import { nameWithoutBrand } from "@/lib/catalog/product-presentation";
import { comboOfferPrice, COMBO_OFFER_PERCENT, useCartStore } from "@/store/cart-store";
import { formatExactPesos } from "@/lib/web-transfer-pricing";
import type { Product } from "@/types/product";
import styles from "@/app/checkout/checkout.module.css";
import panelStyles from "@/components/product-price-panel.module.css";

const pad = (value: number) => String(value).padStart(2, "0");

export type ComboOfferItem = { offerId: string; product: Product; notes?: readonly PerfumeNoteChip[] };

// «Combinalo con» (approved «Pago confirmado» mockup, 02/12/2026). The countdown reads the deadline stored with the
// offers; the server prices each unit again at checkout. Hidden once the offers expire.
// Owner request 03/12: two products side by side fill the box; each keeps its own button.
export function CheckoutComboOffer({ expiresAt, offers }: { expiresAt: string; offers: readonly ComboOfferItem[] }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);
  if (left === 0 || !offers.length) return null;
  const units = left === null ? null : [Math.floor(left / 3600), Math.floor(left % 3600 / 60), left % 60];
  return <section className={styles.offer} aria-labelledby="combinalo-con">
    <div className={styles.offerHead}><h2 id="combinalo-con">Combinalo con</h2></div>
    <div className={styles.offerItems}>{offers.map(offer => <ComboOfferCard key={offer.offerId} expiresAt={expiresAt} {...offer} />)}</div>
    <div className={styles.offerTimer}>
      <p>Termina en</p>
      <p role="timer" aria-live="off" aria-label={units ? `Termina en ${units[0]} horas y ${units[1]} minutos` : undefined}>{units ? units.map(pad).join(":") : "--:--:--"}</p>
    </div>
    <p className={styles.offerNote}>Descuento sobre el precio de contado de {offers.length > 1 ? "cada producto" : "este producto"}, válido 24 h desde la confirmación de tu pago y solo para tu cuenta.</p>
  </section>;
}

function ComboOfferCard({ offerId, expiresAt, product, notes = [] }: ComboOfferItem & { expiresAt: string }) {
  const addOffer = useCartStore(state => state.addOffer);
  const [status, setStatus] = useState<"idle" | "added" | "refused">("idle");
  const cash = product.transferPrice as number;
  const offerPrice = comboOfferPrice(cash);
  const brand = product.attributes?.find(({ name }) => name === "Marca")?.value.trim();
  const title = nameWithoutBrand(product.familyName ?? product.name, brand);
  function add() {
    setStatus(addOffer(product, { id: offerId, expiresAt }) ? "added" : "refused");
  }
  return <div className={styles.offerItem}>
    {/* Owner request 03/12: sideways boutique card: square photo blended on cream, the «Los más elegidos» note chips, price beside the struck one. */}
    <a className={styles.offerProduct} href={`/producto/${product.slug}`}>
      <div className={styles.offerPhoto}><ProductImage compact product={product} /></div>
      <div className={styles.offerBody}>
        {brand ? <p className={styles.offerBrand}>{brand}</p> : null}
        <p className={styles.offerName}>{title}{product.variantLabel ? ` · ${product.variantLabel}` : ""}</p>
        {notes.length ? <PerfumeNoteChips notes={notes} /> : null}
        <p className={styles.offerPrice}><span className="sr-only">Con {COMBO_OFFER_PERCENT}% OFF: </span><strong>{formatExactPesos(offerPrice)}</strong><s><span className="sr-only">Precio de contado: </span>{formatExactPesos(cash)}</s></p>
        <p className={`${styles.offerSavings} ${panelStyles.cashShineLoop}`}>Ahorrás {formatExactPesos(cash - offerPrice)} ({COMBO_OFFER_PERCENT}% OFF)</p>
      </div>
    </a>
    {/* Owner request 04/12: once added, the button pops in as «Ver carrito» with a light sweep and opens the side cart
        (the checkout pages have no header cart). */}
    {status === "added" ? <CartDrawer label="Ver carrito" className={`${styles.offerButton} ${styles.offerButtonAdded}`}>Ver carrito</CartDrawer>
      : <button type="button" className={styles.offerButton} onClick={add}>Agregar al combo</button>}
    {status === "refused" ? <p role="alert" className={styles.offerRefused}>No pudimos sumarlo: ya tenés más de una unidad en el carrito o el producto se agotó.</p> : null}
  </div>;
}
