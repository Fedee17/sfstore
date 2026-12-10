"use client";

import { useMemo, useState } from "react";
import { brand } from "@/lib/brand";
import { getHomeCardPricing } from "@/lib/catalog/home-card-presentation";
import type { HomeFeaturedProduct } from "@/lib/catalog/home-selection";
import { getPublishedPaymentPrices } from "@/lib/products/payment-prices";
import { formatWebPrice } from "@/lib/web-transfer-pricing";
import { cartAddedEvent, useCartStore } from "@/store/cart-store";
import { CartConfirmationLabel, cartConfirmationClass } from "@/components/add-to-cart-button";
import featuredStyles from "./home-featured.module.css";
import styles from "./home-set-builder.module.css";

const price = (product: HomeFeaturedProduct) => getHomeCardPricing(product) ?? { list: product.price, special: product.price };

/** Radio group of one optional piece of the set, closed by its «Sin …» choice (value ""). */
function OptionalGroup({ legend, name, none, products, value, onChange }: {
  legend: string; name: string; none: string; products: HomeFeaturedProduct[]; value: string; onChange: (id: string) => void;
}) {
  if (!products.length) return null;
  return (
    <fieldset className={styles.group}>
      <legend>{legend}</legend>
      {products.map((product) => (
        <label key={product.id} className={styles.option}>
          <input type="radio" name={name} checked={product.id === value} onChange={() => onChange(product.id)} />
          <span className={styles.optionName}>{product.name}</span>
          <span className={styles.optionPrice}>{formatWebPrice(price(product).special)}</span>
        </label>
      ))}
      <label className={styles.option}>
        <input type="radio" name={name} checked={value === ""} onChange={() => onChange("")} />
        <span className={styles.optionName}>{none}</span>
      </label>
    </fieldset>
  );
}

/** «Armá tu set» (owner request 10/12): pick a mate, a bombilla and optionally a termo; the cash total, savings and what
 *  is left for free shipping are derived on every change, and the button adds every chosen piece to the cart. */
export function HomeSetBuilder({ mates, bombillas, termos }: {
  mates: HomeFeaturedProduct[]; bombillas: HomeFeaturedProduct[]; termos: HomeFeaturedProduct[];
}) {
  const [mateId, setMateId] = useState(mates[0]?.id);
  const [bombillaId, setBombillaId] = useState(bombillas[0]?.id ?? "");
  // Most sets go without a termo, so it starts on «Sin termo».
  const [termoId, setTermoId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const addItem = useCartStore((state) => state.addItem);
  const mate = mates.find((product) => product.id === mateId) ?? mates[0];
  const bombilla = bombillas.find((product) => product.id === bombillaId);
  const termo = termos.find((product) => product.id === termoId);

  const { total, saved, missing } = useMemo(() => {
    const chosen = [mate, bombilla, termo].filter((product): product is HomeFeaturedProduct => Boolean(product));
    const total = chosen.reduce((sum, product) => sum + price(product).special, 0);
    const list = chosen.reduce((sum, product) => sum + price(product).list, 0);
    return { total, saved: list - total, missing: Math.max(0, brand.delivery.freeShippingFrom - total) };
  }, [mate, bombilla, termo]);

  if (!mate) return null;

  function addSet() {
    for (const product of [mate, bombilla, termo]) {
      if (product && getPublishedPaymentPrices(product) && product.stock > 0) addItem(product);
    }
    window.dispatchEvent(new Event(cartAddedEvent));
    setConfirmed(true);
    setTimeout(() => setConfirmed(false), 2000);
  }

  return (
    <section id="arma-tu-set" aria-labelledby="set-title" className={`${featuredStyles.section} mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-10`}>
      <h2 id="set-title" className={featuredStyles.sectionTitle}>Tu mate, armado a tu gusto</h2>
      <p className={styles.lead}>Elegí el mate, sumale la bombilla y, si querés, el termo. Ves el total de contado al instante.</p>
      <div className={styles.layout}>
        <div className={styles.photo}>
          <img src="/home/regalo-mates-1600.webp" srcSet="/home/regalo-mates-960.webp 960w, /home/regalo-mates-1600.webp 1600w"
            sizes="(width >= 1152px) 1100px, 100vw" width={1600} height={800} loading="lazy" decoding="async"
            alt="Tres mates sobre una mesa de madera: algarrobo, camionero con cuero e imperial con alpaca" />
          <p className={styles.caption}>Calabaza, algarrobo, cuero y alpaca.</p>
        </div>
        <form className={styles.panel} onSubmit={(event) => { event.preventDefault(); addSet(); }}>
          <h3 className={styles.panelTitle}>Armá tu set</h3>
          <fieldset className={styles.group}>
            <legend>Mate</legend>
            {mates.map((product) => (
              <label key={product.id} className={styles.option}>
                <input type="radio" name="set-mate" checked={product.id === mate.id} onChange={() => setMateId(product.id)} />
                <span className={styles.optionName}>{product.name}</span>
                <span className={styles.optionPrice}>{formatWebPrice(price(product).special)}</span>
              </label>
            ))}
          </fieldset>
          <OptionalGroup legend="Bombilla" name="set-bombilla" none="Sin bombilla" products={bombillas} value={bombillaId} onChange={setBombillaId} />
          <OptionalGroup legend="Termo" name="set-termo" none="Sin termo" products={termos} value={termoId} onChange={setTermoId} />
          <div className={styles.summary}>
            <div aria-live="polite">
              <p className={styles.totalRow}><span>Total de contado</span><strong>{formatWebPrice(total)}</strong></p>
              <p className={styles.note}>
                {saved > 0 ? `Ahorrás ${formatWebPrice(saved)}. ` : ""}
                {missing > 0 ? `Te faltan ${formatWebPrice(missing)} para el envío gratis.` : "Envío gratis con Andreani."}
              </p>
            </div>
            <button type="submit" className={confirmed ? `${styles.buy} ${cartConfirmationClass}` : styles.buy}>
              {confirmed ? <CartConfirmationLabel /> : "Agregar el set al carrito"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
