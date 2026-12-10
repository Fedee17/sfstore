import { FREE_SHIPPING_FROM, freeShippingMissing } from "@/lib/checkout/free-shipping";
import { formatWebPrice } from "@/lib/web-transfer-pricing";
import styles from "./free-shipping-progress.module.css";

/** Owner decision 10/12/2026: how far the cart is from the free Andreani shipping, at the cash price. */
export function FreeShippingProgress({ cashSubtotal }: { cashSubtotal: number }) {
  const missing = freeShippingMissing(cashSubtotal);
  return (
    <div className={styles.progress} data-reached={missing === 0 || undefined}>
      <p role="status">{missing === 0
        ? <><strong>Tenés envío gratis</strong> con Andreani.</>
        : <>Te faltan <strong>{formatWebPrice(missing)}</strong> para el envío gratis.</>}</p>
      <meter aria-hidden="true" min={0} max={FREE_SHIPPING_FROM} value={Math.min(cashSubtotal, FREE_SHIPPING_FROM)} />
    </div>
  );
}
