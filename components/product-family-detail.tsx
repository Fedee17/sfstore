"use client";
import { analyticsItem, track } from "@/lib/analytics/client";

import { useRef, useState } from "react";
import Image from "next/image";
import { canOptimizeImage } from "@/lib/images/remote-images";
import type { Product } from "@/types/product";
import { getFamilyRepresentativeImage } from "@/lib/products/family-presentation";
import { colorSwatches, isColorChoice, swatchBackground } from "@/lib/products/color-swatch";
import { ProductSupportSections } from "@/components/product-purchase-summary";
import { ProductBuyBar } from "@/components/product-buy-bar";
import { ProductPriceOptions } from "@/components/product-price-options";
import { savePaymentPreference, usePaymentPreference } from "@/lib/checkout/payment-preference";
import { getPublishedPaymentPrices } from "@/lib/products/payment-prices";
import { ProductImageGallery } from "@/components/product-image-gallery";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { ProductInformation } from "@/components/product-information";
import { ShippingQuoter } from "@/components/shipping-quoter";
import { publicationAvailable } from "@/lib/products/public-families";
import { getProductWhatsAppLink } from "@/lib/whatsapp";
import { ProductDetailCartIcon, ProductDetailContact, ProductDetailLayout, ProductDetailSummary, productDetailBuyClass } from "@/components/product-detail-layout";

export function ProductFamilyDetail({ product, installments }: { product: Product; installments: number | null }) {
  const variants = product.variants ?? [];
  const [choices, setChoices] = useState<Record<string, string>>({});
  const payment = usePaymentPreference();
  // «Elegí tu color» was tapped: the options still missing are outlined until chosen.
  const [asked, setAsked] = useState(false);
  const galleryRef = useRef<HTMLDivElement>(null);
  const choicesRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const dimensions = [...new Set(variants.flatMap(p => Object.keys(p.variantOptions ?? {})))].sort();
  const complete = dimensions.length > 0 && dimensions.every(d => !!choices[d]);
  const selected = complete ? variants.find(p => dimensions.every(d => p.variantOptions?.[d] === choices[d])) : undefined;
  const cartProduct = selected ? { ...selected, slug: product.slug } : null;
  const prices = getPublishedPaymentPrices(selected ?? product);
  const isColor = isColorChoice(dimensions);
  const askChoice = () => {
    setAsked(true);
    choicesRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  const buyButton = cartProduct ? <AddToCartButton key={cartProduct.id} product={cartProduct} buttonClassName={productDetailBuyClass} icon={<ProductDetailCartIcon />} />
    : complete ? <button type="button" disabled className={`${productDetailBuyClass} disabled:opacity-60`}><ProductDetailCartIcon />Agregar al carrito</button>
    : <button type="button" className={productDetailBuyClass} onClick={askChoice}>{isColor ? "Elegí tu color" : "Elegí una opción"}</button>;
  const representative = getFamilyRepresentativeImage(product);
  const images = selected ? selected.images ?? [] : representative ? [representative.image] : [];

  return <ProductDetailLayout
    gallery={<div ref={galleryRef} className="scroll-mt-4">
      <ProductImageGallery key={selected?.id ?? product.id} images={images} placeholder={product.imagePlaceholder} productName={selected?.name ?? product.name} />
      {!selected && representative ? <p className="mt-2 text-center text-xs leading-5 text-[var(--boutique-muted,#45576A)]">
        Imagen representativa: {representative.label}
      </p> : null}
    </div>}
    details={<>
      {selected ? <ProductInformation key={selected.id} product={selected} standalone /> : null}
      <ProductSupportSections attributes={selected?.attributes} productName={selected?.name ?? product.name} showShippingContact />
    </>}
  >
    <ProductDetailSummary product={product} selected={selected} />
    <div aria-live="polite" className="@container min-w-0 space-y-1">
      {selected ? <p className="text-xs font-semibold text-[var(--boutique-olive,#003B73)]">Precio de la variante elegida</p> : null}
      <ProductPriceOptions prices={prices} from={!selected} installments={installments} payment={payment} onPaymentChange={savePaymentPreference} />
    </div>
    <div ref={choicesRef} className="scroll-mt-4 space-y-3 empty:hidden">{dimensions.map(d => { const values = [...new Set(variants.map(p => p.variantOptions?.[d]).filter((v): v is string => !!v))].sort();
      const swatches = isColor ? colorSwatches(values) : null;
      return <fieldset key={d} className={`min-w-0 rounded-2xl bg-[var(--boutique-surface,#fff)] px-3 pb-3 pt-1 ${asked && !choices[d] ? "border-2 border-[var(--boutique-focus,#0072CE)]" : "border border-[var(--boutique-border,#DCE3EA)]"}`}>
      <legend className="mb-2 break-words px-1 font-semibold text-[var(--boutique-olive,#003B73)]">{choices[d] ? `${d}: ${choices[d]}` : isColor ? "Elegí tu color" : `Elegí ${d.toLowerCase()}`}</legend>
      <div className={`flex flex-wrap ${swatches ? "gap-3 px-1 py-1" : "gap-2"}`}>
        {values.map(value => {
          const matching = variants.filter(p => p.variantOptions?.[d] === value && dimensions.every(other => other === d || !choices[other] || p.variantOptions?.[other] === choices[other]));
          const available = matching.some(p => p.stock > 0), chosen = choices[d] === value;
          const status = !available ? matching.length ? " · Agotado" : " · No disponible" : "";
          const swatch = swatches?.get(value);
          const choose = () => {
              if (choices[d] === value) return;
              const next = { ...choices, [d]: value };
              const variant = variants.find(p => dimensions.every(dimension => p.variantOptions?.[dimension] === next[dimension]));
              const item = variant ? analyticsItem(variant) : null;
              if (item) track("select_item_variant", { items: [item] });
              setChoices(next);
            };
          if (swatch) {
            const label = value + status;
            return <button key={value} type="button" aria-pressed={chosen} aria-label={label} title={label} onClick={choose}
              className={`relative size-11 shrink-0 rounded-full border border-[var(--boutique-border,#DCE3EA)] transition-shadow motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--boutique-focus,#0072CE)] ${chosen ? "ring-2 ring-[var(--boutique-focus,#0072CE)] ring-offset-2" : ""} ${!available ? "mb-4" : ""}`}>
              <span aria-hidden="true" className={`absolute inset-0 rounded-full ${!available ? "opacity-35" : ""}`} style={{ background: swatchBackground(swatch) }} />
              {!available ? <>
                <span aria-hidden="true" className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 rotate-45 bg-[var(--boutique-ink,#102033)]" />
                <span aria-hidden="true" className="absolute left-1/2 top-full mt-1 -translate-x-1/2 text-[0.6875rem] font-semibold leading-none text-[var(--boutique-muted,#45576A)]">Agotado</span>
              </> : null}
            </button>;
          }
          return <button key={value} type="button" aria-pressed={chosen}
            onClick={choose}
            className={`min-h-12 max-w-full break-words rounded-xl border px-3 py-2 text-sm transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--boutique-focus,#0072CE)] lg:min-h-11 ${chosen ? "border-[var(--boutique-focus,#0072CE)] bg-[var(--boutique-focus,#0072CE)]/10 font-semibold text-[var(--boutique-olive,#003B73)] ring-1 ring-[var(--boutique-focus,#0072CE)] lg:ring-0" : "border-[var(--boutique-olive,#003B73)]/40 bg-[var(--boutique-surface,#fff)] text-[var(--boutique-ink,#102033)]"}`}>
            {chosen ? <span aria-hidden="true" className="mr-1">✓</span> : null}
            {value}{status}
          </button>;
        })}
      </div>
    </fieldset>; })}</div>
    {selected || complete ? <div className="flex items-center gap-3">
      {/* Phones: the gallery is off screen while choosing, so the chosen photo also shows here and leads back to it. */}
      {selected?.primaryImageUrl ? <button type="button" aria-label={`Ver la foto de ${dimensions.map(d => choices[d]).join(" · ")}`}
        onClick={() => galleryRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })}
        className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-[var(--boutique-border,#DCE3EA)] bg-[var(--boutique-surface,#fff)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--boutique-focus,#0072CE)] md:hidden">
        <Image key={selected.primaryImageUrl} src={selected.primaryImageUrl} alt="" fill sizes="80px" unoptimized={!canOptimizeImage(selected.primaryImageUrl)} className="object-contain" />
      </button> : null}
      <div role="status" aria-live="polite" aria-atomic="true" className="min-w-0 space-y-1 text-sm">
      {selected ? <>
        <p className="break-words font-semibold">{dimensions.map(d => `${d}: ${choices[d]}`).join(" · ")}</p>
        <p data-testid="variant-stock">{selected.stock > 0 ? `Disponible: ${selected.stock} unidad${selected.stock === 1 ? "" : "es"}` : "Sin stock de esta variante"}</p>
        <p className="hidden break-all text-xs text-[var(--boutique-ink,#102033)]/60 lg:block">SKU: {selected.sku}</p>
      </> : <p>Esta combinación no está disponible.</p>}
      </div>
    </div> : null}
    <div className="grid gap-2">
      <div ref={actionsRef}>{buyButton}</div>
      <ProductDetailContact href={getProductWhatsAppLink(selected ?? product)} inquiry={selected?.stock === 0 ? selected.id : undefined}>
        {selected?.stock === 0 ? "Consultar disponibilidad por WhatsApp" : "Consultar por WhatsApp"}
      </ProductDetailContact>
    </div>
    {publicationAvailable(product) && selected?.stock !== 0 ? <ProductBuyBar watch={actionsRef} prices={prices} from={!selected} payment={payment} installments={installments}>
      {buyButton}
    </ProductBuyBar> : null}
    {publicationAvailable(product) ? <ShippingQuoter /> : null}
    <p className="text-xs leading-5 text-[var(--boutique-ink,#102033)]/70">Agregar al carrito no reserva stock; se verifica al preparar el pedido.</p>
  </ProductDetailLayout>;
}
