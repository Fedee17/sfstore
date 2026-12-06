import { AdminNav } from "@/components/admin/admin-nav";
import { getEffectiveCashPrice } from "@/lib/web-transfer-pricing";
import Link from "next/link";
import { catalogIssues, listingQuality, LOW_STOCK_LIMIT } from "@/lib/admin/catalog-review";

import {
  GetNavigationForm,
  GetNavigationSubmitButton,
} from "@/components/admin/get-navigation-form";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { InventoryAdjustmentForm } from "@/components/admin/products/inventory-adjustment-form";
import { ProductAvailabilitySummary } from "@/components/admin/products/product-availability-summary";
import { adminProductAvailability } from "@/lib/products/product-availability";
import { internalInventoryHref } from "@/lib/admin/internal-inventory";
import { requireAdminSession } from "@/lib/admin-session";
import { isKnownFixture } from "@/lib/commercial-reporting/evidence";
import {
  getAdminCategories,
  getAdminProductPublications,
  type AdminProduct,
  type AdminProductFilters,
} from "@/services/admin";
import {
  archiveProduct,
  toggleProductFeatured,
} from "./actions";

const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
const STATUS_LABELS = { draft: "Borrador", active: "Activo", archived: "Archivado" } as const;
// "historical" reads the read-only historical identities; the others filter the operational catalog in memory.
const AVAILABILITY_FILTERS = [
  ["sellable", "Habilitados para venta nueva"],
  ["unavailable", "No habilitados para venta nueva"],
  ["hidden", "No visibles en la web"],
  ["historical", "Identidades históricas"],
] as const;
type AvailabilityFilter = (typeof AVAILABILITY_FILTERS)[number][0];

function matchesAvailability(product: AdminProduct, filter: AvailabilityFilter | "") {
  if (!filter || filter === "historical") return true;
  // Component combos follow their components' rules, not a single product row.
  if (product.component_offer) return false;
  const availability = adminProductAvailability(product);
  if (filter === "sellable") return availability.newSale.allowed;
  if (filter === "unavailable") return !availability.newSale.allowed;
  return !availability.web.visible;
}

const currencyFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

type ProductsSearchParams = Record<string, string | string[] | undefined>;

type AdminProductsPageProps = {
  searchParams?: Promise<ProductsSearchParams>;
};

function getParam(params: ProductsSearchParams, key: string) {
  const value = params[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function buildProductsUrl(params: {
  search: string;
  category: string;
  status: string;
  stock: string;
  featured: string;
  availability?: string;
  view?: string;
  review?: string;
  quality?: string;
  page?: string;
}) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      query.set(key, value);
    }
  });

  const queryString = query.toString();
  return `/admin/productos${queryString ? `?${queryString}` : ""}`;
}

function getStockState(stock: number) {
  if (stock <= 0) {
    return { label: "Sin stock", className: "bg-sf-danger-soft text-sf-danger" };
  }

  if (stock <= LOW_STOCK_LIMIT) {
    return { label: "Stock bajo", className: "bg-sf-warning-soft text-sf-warning" };
  }

  return { label: "Disponible", className: "bg-sf-success-soft text-sf-success" };
}

function formatMoney(value: number | null | undefined) {
  return value !== null && value !== undefined
    ? currencyFormatter.format(value)
    : "-";
}

function formatMargin(
  cost: number | null | undefined,
  price: number | null | undefined,
) {
  if (cost === null || cost === undefined || cost <= 0) {
    return "-";
  }

  if (price === null || price === undefined || price <= 0) {
    return "-";
  }

  const margin = price - cost;
  const marginPercentage = (margin / price) * 100;

  return `${currencyFormatter.format(margin)} (${marginPercentage.toFixed(0)}%)`;
}

function ListingQualityNote({ product }: { product: Parameters<typeof listingQuality>[0] }) {
  const quality = listingQuality(product);
  if (!quality || quality.score === 100) return null;
  return <p className="mt-1 text-xs text-sf-muted">Ficha {quality.score} % · falta: {quality.missing.join(", ")}</p>;
}

function hasActiveFilters(filters: AdminProductFilters) {
  return Boolean(
    filters.search ||
      filters.category ||
      filters.status ||
      filters.stock ||
      filters.featured,
  );
}

function getPrimaryProductImage(product: AdminProduct) {
  const images = [...(product.product_images ?? [])].sort((first, second) => {
    if (first.is_primary && !second.is_primary) {
      return -1;
    }

    if (!first.is_primary && second.is_primary) {
      return 1;
    }

    return first.sort_order - second.sort_order;
  });

  return images[0] ?? null;
}

function ProductThumbnail({ product }: { product: AdminProduct }) {
  const image = getPrimaryProductImage(product);

  if (!image) {
    return (
      <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-sf-brown-soft text-center text-xs text-sf-muted">
        Sin foto
      </div>
    );
  }

  return (
    <div className="size-14 shrink-0 overflow-hidden rounded-xl border border-sf-border/80 bg-sf-canvas">
      <img
        src={image.url}
        alt={image.alt ?? product.name}
        loading="lazy"
        className="h-full w-full object-cover"
      />
    </div>
  );
}

function PriceBlock({
  label,
  value,
  variant = "neutral",
  note,
}: {
  label: string;
  value: string;
  variant?: "neutral" | "highlight";
  note?: string;
}) {
  return (
    <div className={`min-w-0 rounded-xl p-3 ${variant === "highlight" ? "bg-sf-olive-soft" : "bg-sf-canvas"}`}>
      <p className="break-words text-xs text-sf-muted">{label}</p>
      <p className="mt-1 break-words font-semibold">{value}</p>
      {note ? <p className="mt-0.5 break-words text-xs text-sf-muted">{note}</p> : null}
    </div>
  );
}

export default async function AdminProductsPage({
  searchParams,
}: AdminProductsPageProps) {
  await requireAdminSession();

  const params = searchParams ? await searchParams : {};
  const selectedFilters = {
    search: getParam(params, "search").trim(),
    category: getParam(params, "category").trim(),
    status: getParam(params, "status").trim(),
    stock: getParam(params, "stock").trim(),
    featured: getParam(params, "featured").trim(),
    availability: (AVAILABILITY_FILTERS.find(([value]) => value === getParam(params, "availability"))?.[0] ?? "") as AvailabilityFilter | "",
    view: getParam(params,"view")==="details"?"details":"",
    review: getParam(params,"review")==="incomplete"?"incomplete":"",
    quality: getParam(params,"quality")==="low"?"low":"",
  };
  const productsFilters: AdminProductFilters = {
    requireComplete: true,
    search: selectedFilters.search || undefined,
    category: selectedFilters.category || undefined,
    status: PRODUCT_STATUSES.includes(
      selectedFilters.status as (typeof PRODUCT_STATUSES)[number],
    )
      ? selectedFilters.status
      : undefined,
    stock:
      selectedFilters.stock === "low" || selectedFilters.stock === "out"
        ? selectedFilters.stock
        : undefined,
    featured: selectedFilters.featured === "true" ? true : undefined,
    historical: selectedFilters.availability === "historical" || undefined,
    // Owner review 27/11: archived products are hidden by default ("Todos" shows them again).
    excludeArchived: selectedFilters.status === "" || undefined,
  };

  const [productsResult, categoriesResult] = await Promise.all([
    getAdminProductPublications(productsFilters),
    getAdminCategories(),
  ]);
  const filteredProducts = (productsResult.data ?? []).filter(product=>(!selectedFilters.review || catalogIssues(product).length>0) && (!selectedFilters.quality || (listingQuality(product)?.score ?? 100)<100) && matchesAvailability(product, selectedFilters.availability));
  // Listing review: weakest listings first so the owner completes the worst ones before the rest.
  const products = selectedFilters.quality ? [...filteredProducts].sort((a,b)=>(listingQuality(a)?.score??100)-(listingQuality(b)?.score??100)) : filteredProducts;
  const rawPage=Number(getParam(params,"page")||1);
  const page=Number.isSafeInteger(rawPage)&&rawPage>0&&rawPage<=1000000?rawPage:1;
  const pageProducts=products.slice((page-1)*40,page*40);
  // Featured/archive return to this page and scroll back to the product (owner review 27/11).
  const productsPath = buildProductsUrl({ ...selectedFilters, page: page > 1 ? String(page) : "" });
  const categories = (categoriesResult.data ?? []).filter((category) => !isKnownFixture("category", category.id));
  const isFiltered = hasActiveFilters(productsFilters) || Boolean(selectedFilters.review || selectedFilters.quality || selectedFilters.availability);

  const field = "grid min-w-0 gap-2 text-sm font-semibold";
  const input = "h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal";
  const secondary = "inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40";
  const lowStockCount = products.filter((product) => product.stock > 0 && product.stock <= LOW_STOCK_LIMIT).length;
  const outOfStockCount = products.filter((product) => product.stock <= 0).length;

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div className="flex min-w-0 flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight">Productos</h1>
            <p className="mt-1 text-sm text-sf-muted">Catálogo, stock y destacados.</p>
            <div className="mt-2 flex flex-wrap gap-x-4 text-sm font-semibold text-sf-olive">
              <Link href="/admin/productos/familias" className="inline-flex min-h-11 items-center hover:underline">Familias y variantes</Link>
              <Link href="/admin/productos/componentes" className="inline-flex min-h-11 items-center hover:underline">Cargadores por componentes</Link>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/productos/importar" className={secondary}>Importar</Link>
            <Link href="/admin/productos/masivo" className={secondary}>Cambiar estado en lote</Link>
            <Link href="/admin/productos/precios" className={secondary}>Ajustar precios</Link>
            <Link href="/admin/productos/nuevo" className="inline-flex h-11 items-center justify-center rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong">Nuevo producto</Link>
          </div>
        </div>

        {productsResult.error || categoriesResult.error ? (
          <p className="mt-6 break-words rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">
            {productsResult.error ?? categoriesResult.error}
          </p>
        ) : null}

        <GetNavigationForm className="mt-6 rounded-2xl border border-sf-border/80 bg-sf-surface p-4">
          {selectedFilters.view?<input type="hidden" name="view" value="details"/>:null}
          <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <label className={field}>
              Buscar
              <input name="search" defaultValue={selectedFilters.search} placeholder="Nombre, slug o SKU" className={input} />
            </label>
            <div className="flex gap-2">
              <GetNavigationSubmitButton
                pendingLabel="Buscando..."
                className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
              >
                Aplicar filtros
              </GetNavigationSubmitButton>
              {isFiltered ? <Link href="/admin/productos" className={secondary}>Limpiar</Link> : null}
            </div>
          </div>

          <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <label className={field}>
              Categoría
              <select name="category" defaultValue={selectedFilters.category} className={input}>
                <option value="">Todas</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              Estado
              <select name="status" defaultValue={selectedFilters.status} className={input}>
                <option value="">Activos y borradores</option>
                <option value="all">Todos (incluye archivados)</option>
                {PRODUCT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              Venta y web
              <select name="availability" defaultValue={selectedFilters.availability} className={input}>
                <option value="">Todos</option>
                {AVAILABILITY_FILTERS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              Stock
              <select name="stock" defaultValue={selectedFilters.stock} className={input}>
                <option value="">Todos</option>
                <option value="low">Stock bajo</option>
                <option value="out">Sin stock</option>
              </select>
            </label>
            <label className={field}>
              Destacados
              <select name="featured" defaultValue={selectedFilters.featured} className={input}>
                <option value="">Todos</option>
                <option value="true">Solo destacados</option>
              </select>
            </label>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-6 text-sm">
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="review" value="incomplete" className="size-4 accent-sf-olive" defaultChecked={Boolean(selectedFilters.review)}/> Foto, precio o costo pendientes</label>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="quality" value="low" className="size-4 accent-sf-olive" defaultChecked={Boolean(selectedFilters.quality)}/> Fichas por completar</label>
          </div>
        </GetNavigationForm>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Presentación del catálogo" className="flex flex-wrap gap-2">{[["","Lista compacta"],["details","Detalle y ajustes"]].map(([view,label])=><Link key={view} aria-current={selectedFilters.view===view?"page":undefined} className={`inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold transition ${selectedFilters.view===view?"border-sf-olive bg-sf-olive text-sf-surface":"border-sf-border bg-sf-surface text-sf-olive hover:border-sf-olive/40"}`} href={buildProductsUrl({...selectedFilters,view})}>{label}</Link>)}</nav>
          {!productsResult.error ? <p className="text-sm text-sf-muted">
            {products.length} producto{products.length === 1 ? "" : "s"} · Stock bajo: {lowStockCount} · Sin stock: {outOfStockCount}
          </p> : null}
        </div>

        {productsResult.error ? null : products.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">
            <p className="font-semibold text-sf-heading">{isFiltered ? "Sin resultados" : "Sin productos"}</p>
            <p className="mt-1">{isFiltered ? "Probá con otros filtros." : "Todavía no hay productos en este listado."}</p>
          </div>
        ) : selectedFilters.view!=="details" ? <div className="mt-3 overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">{pageProducts.map(product=>{const availability=product.component_offer?null:adminProductAvailability(product);const readOnly=availability?.historical===true;const internalHref=internalInventoryHref(product);return <article key={product.id} className="grid min-w-0 gap-3 border-t border-sf-border/70 p-4 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_9rem_10rem] sm:items-center">
          <div className="flex min-w-0 items-center gap-3"><ProductThumbnail product={product}/><div className="min-w-0"><h2 className="break-words font-semibold">{product.name}</h2><p className="break-words text-xs text-sf-muted">{product.sku||"Sin SKU"}{product.component_offer?" · Combo":""}</p>{availability?<ProductAvailabilitySummary availability={availability} className="mt-1"/>:null}{catalogIssues(product).length?<p className="mt-1 text-xs font-semibold text-sf-warning">{catalogIssues(product).join(" · ")}</p>:null}<ListingQualityNote product={product}/></div></div>
          <div className="text-sm"><p><span className="text-sf-muted">Lista</span> <strong>{formatMoney(product.price)}</strong></p><p><span className="text-sf-muted">{product.component_offer?"Disponible":"Stock"}</span> <strong>{product.stock}</strong></p></div>
          {internalHref ? <Link href={internalHref} className={secondary}>Inventario interno</Link> : readOnly?<span className="inline-flex min-h-11 items-center justify-center px-4 text-sm text-sf-muted">Sólo lectura</span>:<Link href={`/admin/productos/${product.id}/editar`} className={secondary}>Editar</Link>}
        </article>})}</div> : (
          <div className="mt-3 grid min-w-0 gap-3">
            {pageProducts.map((product) => {
              const stockState = getStockState(product.stock);
              const chargedCash = getEffectiveCashPrice({ price: product.price, transfer_price: product.transfer_price ?? null, cash_price_approved_at: product.cash_price_approved_at });
              const marginBasePrice = chargedCash;
              const availability = product.component_offer ? null : adminProductAvailability(product);
              const readOnly = availability?.historical === true;
              const internalHref = internalInventoryHref(product);

              return (
                <article
                  key={product.id}
                  id={`producto-${product.id}`}
                  className="min-w-0 scroll-mt-4 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 text-sm"
                >
                  <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.9fr)] xl:items-start">
                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 gap-3">
                          <ProductThumbnail product={product} />
                          <div className="min-w-0">
                            <h2 className="break-words text-lg font-semibold leading-snug">{product.name}</h2>
                            <p className="mt-0.5 break-words text-xs text-sf-muted" title={`${product.categories?.name ?? "Sin categoría"} - ${product.slug}`}>
                              {product.categories?.name ?? "Sin categoría"} · <span className="break-all">{product.slug}</span> · SKU {product.sku || "-"}
                            </p>
                            {availability ? <ProductAvailabilitySummary availability={availability} className="mt-2" /> : null}
                          </div>
                        </div>
                        <div className="flex min-w-0 flex-wrap gap-2 sm:justify-end">
                          <span className="rounded-full bg-sf-canvas px-2.5 py-0.5 text-xs font-semibold text-sf-muted">
                            {availability?.statusLabel ?? STATUS_LABELS[product.status as keyof typeof STATUS_LABELS] ?? product.status}
                          </span>
                          {product.featured ? <span className="rounded-full bg-sf-olive-soft px-2.5 py-0.5 text-xs font-semibold text-sf-deep">Destacado</span> : null}
                        </div>
                      </div>

                      <div className="mt-4 grid min-w-0 grid-cols-2 gap-2">
                        <PriceBlock label="Precio lista" value={formatMoney(product.price)} />
                        <PriceBlock label="Transferencia/efectivo" value={formatMoney(chargedCash)} variant="highlight" />
                        <PriceBlock label="Costo" value={formatMoney(product.cost)} />
                        <PriceBlock label="Margen" value={formatMargin(product.cost, marginBasePrice)} note="sobre precio de contado" />
                      </div>
                    </div>

                    <div className="grid min-w-0 gap-2 rounded-xl bg-sf-canvas p-4">
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-sf-muted">{product.component_offer ? "Disponible" : "Stock"}</p>
                          <p className="break-words text-lg font-semibold">
                            {product.stock} unidad{product.stock === 1 ? "" : "es"}
                          </p>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${stockState.className}`}>
                          {stockState.label}
                        </span>
                      </div>

                      {internalHref ? <Link href={internalHref} className={secondary}>Inventario interno</Link> : null}
                      {readOnly ? <p className="break-words text-xs text-sf-muted">Identidad histórica: sólo consulta, sin edición, ajustes ni ventas nuevas.</p> : <div className="grid min-w-0 gap-2">
                        <Link href={`/admin/productos/${product.id}/editar`} className={secondary}>Editar</Link>
                        {!product.component_offer ? <>
                        <form action={toggleProductFeatured} className="min-w-0">
                          <input type="hidden" name="productId" value={product.id} />
                          <input type="hidden" name="slug" value={product.slug} />
                          <input type="hidden" name="featured" value={product.featured ? "false" : "true"} />
                          <input type="hidden" name="returnTo" value={`${productsPath}#producto-${product.id}`} />
                          <PendingSubmitButton
                            pendingLabel="Procesando..."
                            className={`h-11 w-full min-w-0 rounded-xl border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${product.featured ? "border-sf-olive bg-sf-olive-soft text-sf-deep" : "border-sf-border bg-sf-surface text-sf-olive hover:border-sf-olive/40"}`}
                          >
                            {product.featured ? "Quitar destacado" : "Destacar"}
                          </PendingSubmitButton>
                        </form>
                        <InventoryAdjustmentForm
                          productId={product.id}
                          productName={product.name}
                          productSlug={product.slug}
                          currentStock={product.stock}
                        />
                        {product.status !== "archived" ? (
                          <form action={archiveProduct} className="min-w-0">
                            <input type="hidden" name="productId" value={product.id} />
                            <input type="hidden" name="slug" value={product.slug} />
                            <input type="hidden" name="returnTo" value={`${productsPath}#producto-${product.id}`} />
                            <PendingSubmitButton
                              pendingLabel="Archivando..."
                              confirmMessage={`¿Archivar «${product.name}»? Deja de verse en la web y en la venta nueva.`}
                              className="h-11 w-full min-w-0 rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-muted transition hover:border-sf-danger/40 hover:text-sf-danger disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Archivar
                            </PendingSubmitButton>
                          </form>
                        ) : null}
                        </> : null}
                      </div>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {!productsResult.error ? <nav aria-label="Paginación de productos" className="mt-4 flex flex-wrap gap-2">{page>1?<Link className={secondary} href={buildProductsUrl({...selectedFilters,page:String(page-1)})}>Anterior</Link>:null}{page*40<products.length?<Link className={secondary} href={buildProductsUrl({...selectedFilters,page:String(page+1)})}>Siguiente</Link>:null}</nav>:null}
      </section>
    </main>
  );
}
