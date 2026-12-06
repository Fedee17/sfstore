import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { ProductQuickActions } from "./product-quick-actions";

import {
  CATALOG_ATTRIBUTE_KEYS,
  getCatalogAttributeOptionLabel,
  getCatalogAttributeValues,
} from "@/lib/catalog/attribute-config";
import { getQuickCatalogPrimaryImage } from "@/lib/admin/quick-catalog";
import { stockAdjustmentHref } from "@/lib/admin/catalog-review";
import { getPerfumeRecommendationReasons } from "@/lib/admin/perfume-recommendation-reasons";
import type { QuickCatalogProduct } from "@/lib/admin/quick-catalog";
import type { PerfumeRecommendation } from "@/lib/catalog/perfume-recommendation";

type RecommendationTone = "primary" | "secondary" | "unavailable" | "decant";

type ConsultationProductCardProps = {
  product: QuickCatalogProduct;
  recommendation?: PerfumeRecommendation<QuickCatalogProduct>;
  tone?: RecommendationTone;
};


const statusLabels: Record<string, string> = {
  active: "Activo",
  draft: "Borrador",
  archived: "Archivado",
};

const toneClasses: Record<RecommendationTone, string> = {
  primary: "border-sf-olive/35",
  secondary: "border-sf-brown/20",
  unavailable: "border-sf-danger/20 opacity-90",
  decant: "border-[#0066CC]/20",
};

function getStockLabel(stock: number) {
  if (stock <= 0) {
    return {
      label: "Sin stock",
      className: "border-sf-danger/20 bg-sf-danger/10 text-sf-danger",
    };
  }
  if (stock === 1) {
    return {
      label: "Última unidad",
      className: "border-sf-warning/20 bg-[#F5C451]/15 text-sf-warning",
    };
  }
  return {
    label: "En stock",
    className: "border-sf-olive/20 bg-sf-olive/10 text-sf-olive-strong",
  };
}

function formatMoney(value: number | null) {
  return value === null ? "No definido" : adminMoney(value);
}

function getDisplayValues(
  product: QuickCatalogProduct,
  key: keyof typeof CATALOG_ATTRIBUTE_KEYS,
) {
  const attributeKey = CATALOG_ATTRIBUTE_KEYS[key];
  return getCatalogAttributeValues(product.attributes, attributeKey).map(
    (value) => getCatalogAttributeOptionLabel(attributeKey, value),
  );
}

function getPerfumeSummary(product: QuickCatalogProduct) {
  if (product.category?.slug !== "perfumes") return [];
  const commercialCategory = getDisplayValues(product, "commercialCategory")[0];
  const gender = getDisplayValues(product, "gender")[0];
  const families = getDisplayValues(product, "olfactoryFamily");
  const intensity = getDisplayValues(product, "intensity")[0];
  const occasions = getDisplayValues(product, "occasion");
  const mainLine = [
    commercialCategory,
    gender,
    families.length > 0 ? families.join(" / ") : null,
    intensity,
  ].filter(Boolean);

  return [mainLine.join(" · "), occasions.join(" · ")].filter(Boolean);
}

function ProductImage({ product }: { product: QuickCatalogProduct }) {
  const image = getQuickCatalogPrimaryImage(product);
  if (!image) {
    return (
      <div className="flex aspect-square w-full items-center justify-center bg-[#EEE8DA] text-2xl font-semibold text-sf-brown">
        {product.name.slice(0, 1).toUpperCase()}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.url}
      alt={image.alt ?? product.name}
      className="aspect-square w-full object-cover"
      loading="lazy"
    />
  );
}

export function ConsultationProductCard({
  product,
  recommendation,
  tone = "secondary",
}: ConsultationProductCardProps) {
  const stock = getStockLabel(product.stock);
  const perfumeSummary = getPerfumeSummary(product);
  const reasons = recommendation
    ? getPerfumeRecommendationReasons(recommendation)
    : [];

  return (
    <article
      className={`grid min-w-0 overflow-hidden rounded-lg border bg-sf-surface/85 shadow-sm sm:grid-cols-[128px_minmax(0,1fr)] ${toneClasses[tone]}`}
    >
      <div className="overflow-hidden border-b border-sf-brown/10 sm:border-b-0 sm:border-r">
        <ProductImage product={product} />
      </div>

      <div className="min-w-0 p-4">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="break-words text-lg font-semibold leading-snug">
              {product.name}
            </p>
            <p className="mt-1 break-words text-xs text-sf-heading/55">
              {product.category?.name ?? "Sin categoría"}
              {product.sku ? ` · SKU ${product.sku}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {recommendation ? (
              <span className="rounded-full border border-sf-olive/25 bg-sf-olive/10 px-3 py-1 text-xs font-semibold text-sf-olive-strong">
                {recommendation.matchPercentage}% de coincidencia
              </span>
            ) : null}
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${stock.className}`}
            >
              {stock.label}
            </span>
          </div>
        </div>

        {reasons.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {reasons.map((reason) => (
              <span
                key={reason}
                className="rounded-full bg-sf-canvas px-3 py-1 text-xs font-semibold text-sf-brown"
              >
                {reason}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-4 grid min-w-0 gap-2 sm:grid-cols-2">
          <div className="min-w-0 bg-sf-canvas px-3 py-2">
            <p className="text-xs font-semibold text-sf-brown">Precio lista</p>
            <p className="mt-1 break-words font-semibold">
              {formatMoney(product.price)}
            </p>
          </div>
          <div className="min-w-0 bg-sf-olive/10 px-3 py-2">
            <p className="text-xs font-semibold text-sf-olive">
              Efectivo / transferencia
            </p>
            <p className="mt-1 break-words font-semibold">
              {formatMoney(product.transfer_price)}
            </p>
          </div>
        </div>

        {perfumeSummary.length > 0 ? (
          <div className="mt-3 min-w-0 border-l-2 border-sf-brown/20 pl-3 text-sm text-sf-heading/70">
            {perfumeSummary.map((line) => (
              <p key={line} className="break-words">
                {line}
              </p>
            ))}
          </div>
        ) : null}

        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-sf-heading/10 px-3 py-1 font-semibold text-sf-heading/65">
            {statusLabels[product.status] ?? product.status}
          </span>
          <span className="rounded-full border border-sf-heading/10 px-3 py-1 font-semibold text-sf-heading/65">
            {product.stock} unidad{product.stock === 1 ? "" : "es"}
          </span>
        </div>

        <ProductQuickActions id={product.id} name={product.name} price={product.price} special={product.transfer_price} available={product.status==="active"&&product.stock>0} />
        <div className="mt-4 grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
          <details className="group min-w-0 border border-sf-brown/15 bg-sf-canvas px-3 py-2">
            <summary className="cursor-pointer select-none font-semibold text-sf-brown focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive">
              Ver detalle
            </summary>
            <div className="mt-3 grid min-w-0 gap-2 text-xs text-sf-heading/70">
              <p className="break-all">Slug: {product.slug}</p>
              {product.attributes.length > 0 ? (
                product.attributes.map((attribute, index) => (
                  <p
                    key={`${attribute.name}-${attribute.value}-${index}`}
                    className="break-words"
                  >
                    <strong>{attribute.name}:</strong> {attribute.value}
                  </p>
                ))
              ) : (
                <p>Sin atributos comerciales cargados.</p>
              )}
            </div>
          </details>

          <Link
            href={`/admin/productos/${product.id}/editar`}
            className="flex min-h-11 items-center justify-center rounded-md border border-sf-olive/30 px-4 text-center text-sm font-semibold text-sf-olive-strong transition hover:bg-sf-olive/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"
          >
            Editar
          </Link>
          <div className="flex flex-wrap justify-center gap-x-4 text-sm font-semibold text-sf-olive-strong">
            <Link href={stockAdjustmentHref(product)} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive">
              Ajustar stock
            </Link>
            <Link href={`/admin/inventario?view=movements&product=${encodeURIComponent(product.id)}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive">
              Ver movimientos
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
