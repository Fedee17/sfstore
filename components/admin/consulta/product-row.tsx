"use client";

import Image from "next/image";
import Link from "next/link";
import { stockAdjustmentHref } from "@/lib/admin/catalog-review";
import { canSell, hasPrices, optionsText, priceText, productDetails, productTraits, similarProducts, STATUS_LABELS, units } from "@/lib/admin/customer-reply";
import { getQuickCatalogPrimaryImage, type QuickCatalogProduct } from "@/lib/admin/quick-catalog";
import { canOptimizeImage } from "@/lib/images/remote-images";
import { formatWebPrice } from "@/lib/web-transfer-pricing";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "./reply-parts";
import { CopiedText, type Copy } from "./use-copy";

const rowClass = "flex w-full min-w-0 items-center gap-2.5 px-3 py-3 text-left transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive motion-reduce:transition-none sm:gap-3.5 sm:px-4";

function Thumb({ product }: { product: QuickCatalogProduct }) {
  const image = getQuickCatalogPrimaryImage(product);
  return <span aria-hidden="true" className={adminUi.thumb}>{image ? <Image src={image.url} alt="" width={52} height={52} unoptimized={!canOptimizeImage(image.url)} className="size-full object-cover" /> : <span className="text-lg font-semibold">{product.name.slice(0, 1).toUpperCase()}</span>}</span>;
}

function StockTag({ product }: { product: QuickCatalogProduct }) {
  const [text, tone] = product.status !== "active" ? [STATUS_LABELS[product.status] ?? product.status, "bg-sf-warning-soft text-sf-warning"]
    : product.stock <= 0 ? ["Sin stock", "bg-sf-danger-soft text-sf-danger"]
    : product.stock === 1 ? ["Última unidad", "bg-sf-warning-soft text-sf-warning"] : [];
  return text ? <span className={`${adminUi.tag} ${tone}`}>{text}</span> : null;
}

function RowContent({ product, why }: { product: QuickCatalogProduct; why?: readonly string[] }) {
  const showUnits = product.status !== "active" ? product.stock > 0 : product.stock > 1;
  return <>
    <Thumb product={product} />
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-semibold wrap-anywhere">{product.name}</span><StockTag product={product} /></span>
      <span className="mt-0.5 block text-[.9375rem] text-sf-muted">{[...(showUnits ? [units(product.stock)] : []), ...(why ?? productTraits(product))].join(", ")}</span>
    </span>
    <span className="shrink-0 text-right text-[.9375rem] leading-snug tabular-nums">
      <span className="block font-semibold">{Number(product.transfer_price) > 0 ? <><span className="max-sm:sr-only">Contado </span>{formatWebPrice(Number(product.transfer_price))}</> : "Sin precio"}</span>
      {product.price > 0 ? <span className="block text-sm text-sf-muted">Lista {formatWebPrice(product.price)}</span> : null}
    </span>
  </>;
}

type ProductRowProps = {
  product: QuickCatalogProduct;
  products: QuickCatalogProduct[];
  open: boolean;
  onToggle: () => void;
  onOpenProduct: (product: QuickCatalogProduct) => void;
  copy: Copy;
  why?: readonly string[];
  percentage?: number;
  pick?: { checked: boolean; onChange: () => void };
};

/** One product, the same in both ways. It opens in place with everything that can be done with it. */
export function ProductRow({ product, products, open, onToggle, onOpenProduct, copy, why, percentage, pick }: ProductRowProps) {
  return <li className="border-b border-sf-border last:border-b-0">
    <div className="flex items-stretch">
      {pick ? <label className="grid w-11 shrink-0 cursor-pointer place-items-center"><input type="checkbox" checked={pick.checked} onChange={pick.onChange} aria-label={`Incluir ${product.name} en la respuesta`} className="size-[22px] accent-sf-olive" /></label> : null}
      <button type="button" aria-expanded={open} onClick={onToggle} className={rowClass + (pick ? " pl-0 sm:pl-0" : "")}><RowContent product={product} why={why} /></button>
    </div>
    {open ? <ProductActions product={product} products={products} onOpenProduct={onOpenProduct} copy={copy} percentage={percentage} primary={!pick} /> : null}
  </li>;
}

function ProductActions({ product, products, onOpenProduct, copy, percentage, primary }: Pick<ProductRowProps, "product" | "products" | "onOpenProduct" | "copy" | "percentage"> & { primary: boolean }) {
  const missing = product.status === "active" && product.stock <= 0;
  const similar = missing ? similarProducts(product, products) : [];
  const main = primary ? adminUi.primary : adminUi.secondary;
  const wide = " max-sm:w-full";
  const details: [string, string][] = [
    ["Stock", units(product.stock)],
    ["Estado", STATUS_LABELS[product.status] ?? product.status],
    ["Categoría", product.category?.name ?? "Sin categoría"],
    ["Código (SKU)", product.sku ?? "Sin código"],
    ...productDetails(product),
    ["En la tienda", `/producto/${product.slug}`],
  ];
  if (percentage !== undefined) details.push(["Coincidencia", `${Math.round(percentage)}%`]);
  return <div className="px-3 pt-1 pb-2 sm:px-4">
    <div className="flex flex-wrap gap-2.5">
      {similar.length ? <button type="button" onClick={() => copy.copy(product.id, optionsText(similar, `¡Hola! ${product.name} ahora no me queda. Parecido y con stock tengo:`))} className={main + wide}>Copiar respuesta con parecidos</button> : null}
      <button type="button" disabled={!hasPrices(product)} onClick={() => copy.copy(product.id, priceText(product))} className={(similar.length ? adminUi.secondary : main) + wide}>Copiar precio</button>
      {canSell(product) ? <Link href={`/admin/ventas/nueva?product=${encodeURIComponent(product.id)}`} className={adminUi.secondary + wide}>Vender este producto</Link> : null}
      {missing ? <Link href="/admin/pedidos/nuevo" className={adminUi.secondary + wide}>Anotar encargo</Link> : null}
    </div>
    {hasPrices(product) ? null : <p className={adminUi.note + " mt-3"}>Le falta el precio: no se puede copiar ni vender.</p>}
    <CopiedText id={product.id} copied={copy.copied} />
    {similar.length ? <section className="my-5">
      <h3 className="mb-2 font-semibold">Parecidos con stock</h3>
      <ul className={adminUi.list}>{similar.map(item => <li key={item.id} className="border-b border-sf-border last:border-b-0"><button type="button" onClick={() => onOpenProduct(item)} className={rowClass}><RowContent product={item} /></button></li>)}</ul>
    </section> : null}
    <More title="Más opciones" className="mt-3.5">
      <dl>{details.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-b border-sf-border/70 py-2.5"><dt className="shrink-0 text-sf-muted">{label}</dt><dd className="min-w-0 text-right wrap-anywhere">{value}</dd></div>)}</dl>
      {product.attributes.length ? null : <p className="mt-2.5 text-sf-muted">Sin características cargadas.</p>}
      <div className="mt-2 flex flex-wrap gap-x-6">
        <Link href={`/admin/productos/${product.id}/editar`} className={adminUi.link}>Editar producto</Link>
        <Link href={stockAdjustmentHref(product)} className={adminUi.link}>Ajustar stock</Link>
        <Link href={`/admin/inventario?view=movements&product=${encodeURIComponent(product.id)}`} className={adminUi.link}>Ver movimientos</Link>
        <button type="button" onClick={() => copy.copy(product.id, `${window.location.origin}/producto/${product.slug}`)} className={adminUi.link}>Copiar enlace de la tienda</button>
      </div>
    </More>
  </div>;
}
