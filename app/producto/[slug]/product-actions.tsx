"use client";

import { useRef } from "react";
import { getProductWhatsAppLink } from "@/lib/whatsapp";
import { useCartStore, cartItemKey } from "@/store/cart-store";
import type { Product } from "@/types/product";
import { CartConfirmationLabel, cartConfirmationClass, useCartAddConfirmation } from "@/components/add-to-cart-button";
import { ProductDetailCartIcon, ProductDetailContact, productDetailBuyClass } from "@/components/product-detail-layout";
import { ProductBuyBar } from "@/components/product-buy-bar";
import { ProductPriceOptions } from "@/components/product-price-options";
import { savePaymentPreference, usePaymentPreference } from "@/lib/checkout/payment-preference";
import { getPublishedPaymentPrices } from "@/lib/products/payment-prices";

type ProductActionsProps = {
  product: Product;
  installments: number | null;
};

/** Price options and purchase actions of a simple product or combo page. */
export function ProductActions({ product, installments }: ProductActionsProps) {
  const key = product.combo ? `${product.combo.presentationId}:${product.combo.connector}` : product.id;
  const payment = usePaymentPreference();
  const actionsRef = useRef<HTMLDivElement>(null);
  const { addToCart, confirmed, feedback, announcement } = useCartAddConfirmation(product, key);
  const cartItem = useCartStore((state) => state.items.find((item) => cartItemKey(item) === key));
  const currentQuantity = cartItem?.quantity ?? 0;
  // List and cash price must both be valid: checkout charges the cash price.
  const prices = getPublishedPaymentPrices(product);
  const validPrice = prices !== null;
  const isAvailable = product.stock > 0 && validPrice;
  const reachedCartLimit = cartItem ? cartItem.quantity >= cartItem.stock : false;
  const isAtMaxStock = isAvailable && (reachedCartLimit || currentQuantity >= product.stock);

  const buyButton = (
    <button
      type="button"
      data-buy-action=""
      onClick={addToCart}
      disabled={!confirmed && isAtMaxStock}
      aria-disabled={confirmed || undefined}
      className={confirmed ? `${productDetailBuyClass} ${cartConfirmationClass}` : `${productDetailBuyClass} disabled:opacity-60 motion-reduce:transition-none`}
    >
      {confirmed ? <CartConfirmationLabel /> : <><ProductDetailCartIcon />{isAtMaxStock ? "Stock máximo en carrito" : "Agregar al carrito"}</>}
    </button>
  );

  return (
    <section aria-label="Precio y compra" className="@container min-w-0 space-y-3">
      <ProductPriceOptions prices={prices} installments={installments} payment={payment} onPaymentChange={savePaymentPreference} />
      <div className="grid min-w-0 gap-2">
        {isAvailable ? <div ref={actionsRef}>{buyButton}</div> : (
          <ProductDetailContact href={getProductWhatsAppLink(product)} inquiry={validPrice ? product.id : undefined}>
            {validPrice ? "Consultar disponibilidad" : "Consultar precio"}
          </ProductDetailContact>
        )}
        {isAvailable ? <ProductDetailContact href={getProductWhatsAppLink(product)} /> : null}
        {/* Status messages stay inside the actions grid, as in the approved design, so they add no spacing. */}
        <p role="status" aria-atomic="true" className={feedback ? "break-words text-sm font-semibold text-[var(--boutique-olive,#003B73)]" : "sr-only"}>
          {announcement}
        </p>
      </div>
      {isAvailable ? <ProductBuyBar watch={actionsRef} prices={prices} payment={payment} installments={installments}>{buyButton}</ProductBuyBar> : null}
    </section>
  );
}
