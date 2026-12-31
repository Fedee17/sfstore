"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { canOptimizeImage } from "@/lib/images/remote-images";
import { readPhotoBackground } from "@/lib/images/photo-background";
import { publicationAvailable } from "@/lib/products/public-families";
import { getSavingsPercent } from "@/lib/pricing";
import { cardCashPrice, formatWebPrice, hasValidWebPrice } from "@/lib/web-transfer-pricing";
import { getProductWhatsAppLink } from "@/lib/whatsapp";
import type { PublicProduct } from "@/services/products";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { AnalyticsView } from "@/components/analytics-view";
import { analyticsItem } from "@/lib/analytics/client";
import { cardPhotoFraming } from "@/lib/catalog/card-photo-framing";
import { nameWithoutBrand } from "@/lib/catalog/product-presentation";
import { PerfumeNoteChips } from "@/components/perfume-note-chips";
import { MateFeatureChips } from "@/components/mate-feature-chips";
import { mateCardFeatures } from "@/lib/catalog/mate-card-features";
import { isMateroSubcategory } from "@/lib/catalog/matero-taxonomy";
import { ProductPricePanel } from "@/components/product-price-panel";
import { getPublicInstallments } from "@/lib/payments/installments";
import type { CardProduct } from "@/lib/catalog/perfume-card-notes";
import { availableColors, swatchBackground } from "@/lib/products/color-swatch";
import styles from "./product-card.module.css";

const CARD_COLORS = 5;

/** Colors to choose from, over the card photo: circles, or how many there are when a color has no known swatch. */
function CardColors({ colors }: { colors: NonNullable<ReturnType<typeof availableColors>> }) {
  const { names, swatches } = colors;
  return <span aria-hidden="true" className={styles.colors}>
    {swatches ? <>
      {[...swatches].slice(0, CARD_COLORS).map(([name, swatch]) => <span key={name} className={styles.color} style={{ background: swatchBackground(swatch) }} />)}
      {names.length > CARD_COLORS ? `+${names.length - CARD_COLORS}` : null}
    </> : `${names.length} colores`}
  </span>;
}

// Card widths: 2 columns on phones, 3 on tablets, up to ~300 px in the desktop grids; cart/checkout thumbnails are 64-80 px.
const CARD_PHOTO_SIZES = "(min-width: 1024px) 320px, (min-width: 768px) 34vw, 50vw";
const CART_PHOTO_SIZES = "80px";

type CardPricing = { list: number; special: number; savings: number | null; reduced: boolean };
type ProductImageProps = {
  product: Pick<PublicProduct, "primaryImageUrl" | "primaryImageAlt" | "name" | "imagePlaceholder">;
  compact?: boolean;
  isolatedPhoto?: string | null;
  loading?: "eager" | "lazy";
  onImageError?: () => void;
};

export function ProductImage({ product, compact = false, loading = "lazy", isolatedPhoto, onImageError }: ProductImageProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [background, setBackground] = useState<{ url: string; kind: "scene" | "plain" } | null>(null);
  const isolated = Boolean(isolatedPhoto);
  const url = isolatedPhoto === undefined ? product.primaryImageUrl : isolatedPhoto;
  const imageClass = compact ? styles.cartPhoto : styles.photo;
  const fetchPriority = loading === "eager" ? "low" : undefined;
  function handleFailure() {
    setFailedUrl(url ?? null);
    onImageError?.();
  }
  const inspectImage = (image: HTMLImageElement | null) => {
    if (!image?.complete) return;
    if (image.naturalWidth === 0) return handleFailure();
    // Owner request 01/12: photos with a scene behind the product fill short card frames (product-card.module.css).
    if (compact || isolated || !url || background?.url === url) return;
    const kind = readPhotoBackground(image);
    if (kind) setBackground({ url, kind });
  };

  if (url && failedUrl !== url) {
    const framing = compact || isolated ? null : cardPhotoFraming(url);
    const zoomOut = framing?.width && framing.width < 1 ? framing.width : null;
    const framedStyle = framing ? {
      objectPosition: `50% ${framing.focusY}%`,
      ...(zoomOut ? { left: `${(1 - zoomOut) * 50}%`, width: `${zoomOut * 100}%` } : {}),
      ...(framing.zoom ? { transform: `scale(${framing.zoom})` } : {}),
    } : undefined;
    // 01/12: the square box is filled from a resized copy near its width instead of the full original.
    const image = { src: url, fill: true, sizes: compact ? CART_PHOTO_SIZES : CARD_PHOTO_SIZES, unoptimized: !canOptimizeImage(url), loading, fetchPriority } as const;
    return (
      <div className={imageClass} data-isolated={isolated ? true : undefined} data-background={background?.url === url ? background.kind : undefined}>
        {zoomOut ? <Image {...image} alt="" aria-hidden="true" className={styles.backdrop} /> : null}
        <Image {...image} alt={product.primaryImageAlt ?? product.name} style={framedStyle}
          ref={inspectImage}
          onLoad={({ currentTarget }) => inspectImage(currentTarget)}
          onError={handleFailure} />
      </div>
    );
  }

  return <div className={imageClass} role="img" aria-label={`Imagen no disponible de ${product.name}`}>
    <span className={styles.placeholder}>Imagen no disponible</span>
  </div>;
}

export function ProductCard({ product, label, featured = false, directPurchase = !featured, recommendation, featuredPricing, compact = false, from = false, presentation, hideLabel = false, imageLoading, onImageError, homeLayout, isolatedPhoto, pricePanel }: {
  product: CardProduct;
  label: string;
  featured?: boolean;
  directPurchase?: boolean;
  recommendation?: string | null;
  featuredPricing?: CardPricing | null;
  compact?: boolean;
  from?: boolean;
  presentation?: "catalog" | "related";
  hideLabel?: boolean;
  homeLayout?: "featured" | "ritual";
  isolatedPhoto?: string;
  pricePanel?: ReactNode;
  imageLoading?: ProductImageProps["loading"];
  onImageError?: () => void;
}) {
  const available = publicationAvailable(product);
  const validPrice = hasValidWebPrice(product.price);
  const transfer = cardCashPrice(product);
  const pricing = featured ? featuredPricing : transfer === null ? null : {
    list: product.price,
    special: transfer,
    savings: getSavingsPercent(product.price, transfer),
    reduced: transfer < product.price,
  };
  const description = featured ? recommendation ?? product.shortDescription : product.shortDescription;
  const brand = product.attributes?.find(({ name }) => name === "Marca")?.value.trim();
  // The brand label above already names it: the title shows the perfume only (the stored name stays complete).
  const title = brand ? nameWithoutBrand(product.name, brand) : product.name;
  const href = `/producto/${encodeURIComponent(product.slug)}`;
  const related = presentation === "related";
  const fromLabel = featured ? from : (compact || related) && product.kind === "family";
  const Heading = featured || related ? "h3" : "h2";
  const catalogCard = presentation === "catalog";
  const showCategory = !catalogCard && !hideLabel;
  const chooseVariant = product.kind === "family";
  const familyColors = chooseVariant ? availableColors(product.variants) : null;
  const colors = familyColors && familyColors.names.length > 1 ? familyColors : null;
  const canPurchase = !related && directPurchase && available && validPrice && Boolean(product.primaryImageUrl?.trim()) && !chooseVariant;
  // Owner decision 01/12 («Los más elegidos»): note chips between the title and the price; the price box comes as pricePanel.
  const featuredHome = homeLayout === "featured";
  // Owner decision 03/12: every other perfume card (catalog, search, related) is the «Los más elegidos» card.
  // Owner decision 10/12: so is every Mates-section card, with characteristic chips where perfumes show their notes.
  const boutiqueCard = !homeLayout && (product.category === "perfumes" || isMateroSubcategory(product.categorySlug ?? product.category));
  const notesCard = featuredHome || boutiqueCard;
  const notes = product.cardNotes ?? [];
  const features = product.category === "perfumes" ? [] : mateCardFeatures(product);

  return (
    <article className={styles.card} data-featured={featured || undefined} data-presentation={presentation} data-home-layout={homeLayout} data-boutique-card={boutiqueCard || undefined} data-product-slug={product.slug}>
      {!featured || directPurchase ? <AnalyticsView event="view_item_list" identity={`${label}:${product.id}`} params={{ items: [analyticsItem(product)].filter(Boolean) }} /> : null}
      <a href={href} aria-label={`Ver producto ${product.name}`} className={styles.imageLink}>
        <ProductImage product={product} loading={imageLoading}
          isolatedPhoto={isolatedPhoto} onImageError={onImageError} />
        {colors ? <CardColors colors={colors} /> : null}
      </a>
      <div className={styles.body}>
        {colors ? <p className="sr-only">Colores: {colors.names.join(", ")}</p> : null}
        {showCategory || brand || !available ? <div className={styles.meta}>
          {showCategory ? <span className={styles.category}>{label}</span> : null}
          {brand ? <span className={styles.brand}>{brand}</span> : null}
          {!available ? <span className={styles.availability} data-available={false}>Agotado</span> : null}
        </div> : null}
        <Heading className={styles.name}>{catalogCard ? <a href={href} className={styles.nameLink}>{title}</a> : title}</Heading>
        {/* Owner request 20/11: Ritual Matero cards show the title only, without description. */}
        {description && !related && !homeLayout && !boutiqueCard ? <p className={styles.description}>{description}</p> : null}
        {notesCard ? <div className={styles.homeNotes}>{notes.length ? <PerfumeNoteChips notes={notes} /> : features.length ? <MateFeatureChips features={features} /> : null}</div> : null}
        <div className={styles.bottom}>
          {pricePanel ?? (boutiqueCard && transfer !== null ? <ProductPricePanel prices={{ list: product.price, cash: transfer }} from={fromLabel}
            variant="options" installments={getPublicInstallments()} /> : pricing ? (
            <>
              {pricing.reduced || !featured ? <p className={styles.list}>
                {featured ? <span className="sr-only">Precio de lista: </span> : "Lista: "}
                {fromLabel ? "Desde " : ""}<s>{formatWebPrice(pricing.list)}</s>
              </p> : null}
              <div className={styles.priceRow}>
                <p className={styles.special}><span className="sr-only">Precio especial: </span>{fromLabel ? <small>Desde </small> : null}{formatWebPrice(pricing.special)}</p>
                <div className={styles.badges}>
                  <span className={styles.payment}>{pricing.savings !== null ? `${pricing.savings}% OFF · ` : ''}Contado</span>
                </div>
              </div>
            </>
          ) : <p className={styles.list}>Precio a confirmar</p>)}
          <div className={styles.actions}>
            {related || validPrice && (chooseVariant || !canPurchase && (!directPurchase || available)) ? <a href={href} className={styles.button}>{chooseVariant && !related ? "Elegir opción" : "Ver producto"}</a> : null}
            {canPurchase ? <AddToCartButton product={product} compact primary={catalogCard || featured} buttonClassName={homeLayout || catalogCard ? styles.homeBuy : undefined} /> : null}
            {!related && directPurchase && (!available || !validPrice) ? <a href={getProductWhatsAppLink(product)} target="_blank" rel="noopener noreferrer" className={styles.secondary}
              data-inquiry={validPrice ? product.id : undefined}>
              {validPrice ? "Sin stock: consultar" : "Consultar precio"}
            </a> : null}
          </div>
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products, label, priceMode = "full", presentation }: { products: CardProduct[]; label: string; priceMode?: "full" | "compact"; presentation?: "catalog" }) {
  if (!products.length) {
    return (
      <div className={`${styles.empty} mt-6 rounded-2xl p-6 text-center`}>
        <h2 className="catalog-subtitle">La vidriera se está preparando</h2>
        <p className={`${styles.emptyText} mx-auto mt-3 max-w-lg text-sm leading-6`}>
          Todavía no hay productos disponibles en esta categoría. Consultanos y te ayudamos a encontrar una opción para regalar o disfrutar.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.grid}>
      {products.map((product) => <ProductCard key={product.id} product={product} label={label} compact={priceMode === "compact"} presentation={presentation} />)}
    </div>
  );
}

