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

type Step = "mate" | "bombilla" | "termo";

/** Opens and closes its content with a height and fade transition (owner report 10/12); closed content is inert. */
function Reveal({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className={styles.reveal} data-open={open} inert={!open}>
      <div>{children}</div>
    </div>
  );
}

/** Radio list of one piece of the set. */
function Choices({ legend, hideLegend = false, name, products, value, onChange }: {
  legend: string; hideLegend?: boolean; name: string; products: HomeFeaturedProduct[]; value: string; onChange: (id: string) => void;
}) {
  return (
    <fieldset className={styles.group}>
      <legend className={hideLegend ? "sr-only" : undefined}>{legend}</legend>
      {products.map((product) => (
        <label key={product.id} className={styles.option}>
          <input type="radio" name={name} checked={product.id === value} onChange={() => onChange(product.id)} />
          <span className={styles.optionName}>{product.name}</span>
          <span className={styles.optionPrice}>{formatWebPrice(price(product).special)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** A piece already chosen while another one is open: its name and price, and «Cambiar» to open its list again. */
function Chosen({ label, product, onChange }: { label: string; product: HomeFeaturedProduct; onChange: () => void }) {
  return (
    <div className={styles.chosen}>
      <span className={styles.optionName}><span className={styles.chosenLabel}>{label}</span>{product.name}</span>
      <span className={styles.optionPrice}>{formatWebPrice(price(product).special)}</span>
      <button type="button" className={styles.change} onClick={onChange} aria-label={`Cambiar ${label.toLowerCase()}`}>Cambiar</button>
    </div>
  );
}

/** «Sumar bombilla» / «Sumar termo»: ticking it opens that piece's list (owner request 10/12) and the row lets go of its
 *  box, so it reads as the list's heading (owner request 10/12; the legend stays for screen readers only); unticking
 *  takes it out. */
function Extra({ label, pick, step, active, products, value, onPick, onToggle, onOpen }: {
  label: string; pick: string; step: Step; active: Step; products: HomeFeaturedProduct[]; value: string;
  onPick: (id: string) => void; onToggle: (on: boolean) => void; onOpen: () => void;
}) {
  if (!products.length) return null;
  const chosen = products.find((product) => product.id === value);
  const open = Boolean(chosen) && active === step;
  return (
    <>
      <div className={styles.extra} data-open={open}>
        <label className={styles.option}>
          <input type="checkbox" checked={Boolean(chosen)} onChange={(event) => onToggle(event.target.checked)} />
          <span className={styles.optionName}>{open ? label : chosen ? chosen.name : `Sumar ${label.toLowerCase()}`}</span>
          {chosen && !open ? <span className={styles.optionPrice}>{formatWebPrice(price(chosen).special)}</span> : null}
        </label>
        {chosen && !open ? <button type="button" className={styles.change} onClick={onOpen} aria-label={`Cambiar ${label.toLowerCase()}`}>Cambiar</button> : null}
      </div>
      <Reveal open={open}><Choices legend={pick} hideLegend name={`set-${step}`} products={products} value={value} onChange={onPick} /></Reveal>
    </>
  );
}

/** «Armá tu set» (owner request 10/12): pick a mate and, if wanted, a bombilla and a termo — only the piece being chosen
 *  shows its list, the others stay as one line. The cash total, savings and what is left for free shipping are derived
 *  on every change, and the button adds every chosen piece to the cart. */
export function HomeSetBuilder({ mates, bombillas, termos }: {
  mates: HomeFeaturedProduct[]; bombillas: HomeFeaturedProduct[]; termos: HomeFeaturedProduct[];
}) {
  const [mateId, setMateId] = useState(mates[0]?.id ?? "");
  const [bombillaId, setBombillaId] = useState("");
  const [termoId, setTermoId] = useState("");
  const [step, setStep] = useState<Step>("mate");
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

  const toggle = (piece: "bombilla" | "termo", list: HomeFeaturedProduct[], set: (id: string) => void) => (on: boolean) => {
    set(on ? list[0].id : "");
    setStep(on ? piece : "mate");
  };

  return (
    <section id="arma-tu-set" aria-labelledby="set-title" className={`${featuredStyles.section} mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-10`}>
      <h2 id="set-title" className={featuredStyles.sectionTitle}>Tu mate, armado a tu gusto</h2>
      <p className={styles.lead}>Elegí el mate y sumale la bombilla o el termo. Ves el total de contado al instante.</p>
      <div className={styles.layout}>
        <div className={styles.photo}>
          <img src="/home/regalo-mates-1600.webp" srcSet="/home/regalo-mates-960.webp 960w, /home/regalo-mates-1600.webp 1600w"
            sizes="(width >= 1024px) 620px, 100vw" width={1600} height={800} loading="lazy" decoding="async"
            alt="Tres mates sobre una mesa de madera: algarrobo, camionero con cuero e imperial con alpaca" />
          <p className={styles.caption}>Calabaza, algarrobo, cuero y alpaca.</p>
        </div>
        <form className={styles.panel} onSubmit={(event) => { event.preventDefault(); addSet(); }}>
          <h3 className={styles.panelTitle}>Armá tu set</h3>
          <Reveal open={step === "mate"}><Choices legend="Mate" name="set-mate" products={mates} value={mate.id} onChange={setMateId} /></Reveal>
          <Reveal open={step !== "mate"}><Chosen label="Mate" product={mate} onChange={() => setStep("mate")} /></Reveal>
          <Extra label="Bombilla" pick="Elegí la bombilla" step="bombilla" active={step} products={bombillas} value={bombillaId} onPick={setBombillaId}
            onToggle={toggle("bombilla", bombillas, setBombillaId)} onOpen={() => setStep("bombilla")} />
          <Extra label="Termo" pick="Elegí el termo" step="termo" active={step} products={termos} value={termoId} onPick={setTermoId}
            onToggle={toggle("termo", termos, setTermoId)} onOpen={() => setStep("termo")} />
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
