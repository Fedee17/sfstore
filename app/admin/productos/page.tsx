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
    return {
      label: "Sin stock",
      className: "border-sf-brown/25 bg-sf-brown/10 text-sf-brown",
    };
  }

  if (stock <= LOW_STOCK_LIMIT) {
    return {
      label: "Stock bajo",
      className: "border-sf-brown/25 bg-sf-canvas text-sf-brown",
    };
  }

  return {
    label: "Disponible",
    className: "border-sf-olive/25 bg-sf-olive/10 text-sf-olive",
  };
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
  return <p className="mt-1 text-xs text-sf-ink/60">Ficha {quality.score} % · falta: {quality.missing.join(", ")}</p>;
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
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-sf-brown/15 bg-sf-canvas text-center text-[10px] font-semibold uppercase tracking-[0.08em] text-sf-brown/70 sm:h-16 sm:w-16">
        Sin imagen
      </div>
    );
  }

  return (
    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-sf-brown/15 bg-sf-canvas sm:h-16 sm:w-16">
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
    <div
      className={
        variant === "highlight"
          ? "min-w-0 overflow-hidden rounded-2xl border border-sf-olive/15 bg-sf-olive/5 p-4"
          : "min-w-0 overflow-hidden rounded-2xl border border-sf-brown/10 bg-sf-canvas p-4"
      }
    >
      <p
        className={
          variant === "highlight"
            ? "break-words text-xs font-semibold uppercase tracking-[0.08em] text-sf-olive"
            : "break-words text-xs font-semibold uppercase tracking-[0.08em] text-sf-brown"
        }
      >
        {label}
      </p>
      <p className="mt-2 break-words font-semibold">{value}</p>
      {note ? (
        <p className="mt-1 break-words text-xs text-sf-heading/45">{note}</p>
      ) : null}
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

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <div className="mx-auto flex max-w-6xl flex-wrap gap-4 px-5 pt-6"><Link href="/admin/productos/familias" className="font-semibold underline">Administrar familias y variantes</Link><Link href="/admin/productos/componentes" className="font-semibold underline">Cargadores por componentes</Link></div>
      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <div className="flex min-w-0 flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="min-w-0">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-sf-brown">
              Admin
            </p>
            <h1 className="mt-3 break-words text-4xl font-semibold">
              Productos
            </h1>
            <p className="mt-2 break-words text-sm text-sf-heading/60">
              Gestión del catálogo, ajustes auditables de stock y productos destacados.
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link
              href="/admin/productos/importar"
              className="w-full rounded-full border border-sf-brown/30 px-6 py-3 text-center text-sm font-semibold text-sf-brown transition hover:border-sf-olive hover:text-sf-olive sm:w-auto"
            >
              Importar productos
            </Link>
            <Link
              href="/admin/productos/masivo"
              className="w-full rounded-full border border-sf-brown/30 px-6 py-3 text-center text-sm font-semibold text-sf-brown transition hover:border-sf-olive hover:text-sf-olive sm:w-auto"
            >
              Cambiar estado en lote
            </Link>
            <Link
              href="/admin/productos/precios"
              className="w-full rounded-full border border-sf-brown/30 px-6 py-3 text-center text-sm font-semibold text-sf-brown transition hover:border-sf-olive hover:text-sf-olive sm:w-auto"
            >
              Ajustar precios
            </Link>
            <Link
              href="/admin/productos/nuevo"
              className="w-full rounded-full bg-sf-olive px-6 py-3 text-center text-sm font-semibold text-sf-on-deep transition hover:bg-sf-olive-strong sm:w-auto"
            >
              Nuevo producto
            </Link>
          </div>
        </div>

        {productsResult.error || categoriesResult.error ? (
          <div className="mt-8 overflow-hidden rounded-3xl border border-sf-brown/20 bg-sf-surface/70 p-5 text-sm font-semibold text-sf-brown">
            <p className="break-words">
              {productsResult.error ?? categoriesResult.error}
            </p>
          </div>
        ) : null}

        <GetNavigationForm className="mt-8 overflow-hidden rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm">
          {selectedFilters.view?<input type="hidden" name="view" value="details"/>:null}
          <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <label className="grid min-w-0 gap-2">
              <span className="break-words text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Buscar producto
              </span>
              <input
                name="search"
                defaultValue={selectedFilters.search}
                placeholder="Nombre, slug o SKU"
                className="h-12 min-w-0 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              />
            </label>

            <div className="grid min-w-0 gap-2 sm:grid-cols-2">
              <GetNavigationSubmitButton
                pendingLabel="Buscando..."
                className="h-12 min-w-0 rounded-2xl bg-sf-olive px-5 text-sm font-semibold text-sf-on-deep transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
              >
                Aplicar filtros
              </GetNavigationSubmitButton>
              {isFiltered ? (
                <Link
                  href="/admin/productos"
                  className="flex h-12 min-w-0 items-center justify-center rounded-2xl border border-sf-brown/30 px-5 text-center text-sm font-semibold text-sf-brown transition hover:border-sf-brown hover:bg-sf-canvas"
                >
                  Limpiar
                </Link>
              ) : null}
            </div>
          </div>

          <div className="mt-4 grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-5">
            <label className="grid min-w-0 gap-2">
              <span className="break-words text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Categoría
              </span>
              <select
                name="category"
                defaultValue={selectedFilters.category}
                className="h-12 min-w-0 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              >
                <option value="">Todas</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid min-w-0 gap-2">
              <span className="break-words text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Estado
              </span>
              <select
                name="status"
                defaultValue={selectedFilters.status}
                className="h-12 min-w-0 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              >
                <option value="">Activos y borradores</option>
                <option value="all">Todos (incluye archivados)</option>
                {PRODUCT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid min-w-0 gap-2">
              <span className="break-words text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Venta y web
              </span>
              <select
                name="availability"
                defaultValue={selectedFilters.availability}
                className="h-12 min-w-0 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              >
                <option value="">Todos</option>
                {AVAILABILITY_FILTERS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid min-w-0 gap-2">
              <span className="break-words text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Stock
              </span>
              <select
                name="stock"
                defaultValue={selectedFilters.stock}
                className="h-12 min-w-0 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              >
                <option value="">Todos</option>
                <option value="low">Stock bajo</option>
                <option value="out">Sin stock</option>
              </select>
            </label>

            <label className="grid min-w-0 gap-2">
              <span className="break-words text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Destacados
              </span>
              <select
                name="featured"
                defaultValue={selectedFilters.featured}
                className="h-12 min-w-0 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              >
                <option value="">Todos</option>
                <option value="true">Solo destacados</option>
              </select>
            </label>
          </div>
          <label className="mt-4 flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="review" value="incomplete" defaultChecked={Boolean(selectedFilters.review)}/> Sólo productos con foto, precio o costo pendientes</label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="quality" value="low" defaultChecked={Boolean(selectedFilters.quality)}/> Sólo fichas con presentación por completar (foto, texto alternativo, descripción o atributos)</label>
        </GetNavigationForm>

        <nav aria-label="Presentación del catálogo" className="mt-5 flex flex-wrap gap-4 text-sm font-semibold">{[["","Lista compacta"],["details","Detalle y ajustes"]].map(([view,label])=><Link key={view} aria-current={selectedFilters.view===view?"page":undefined} className="inline-flex min-h-11 items-center rounded-full border border-sf-brown/25 px-4" href={buildProductsUrl({...selectedFilters,view})}>{label}</Link>)}</nav>

        {!productsResult.error ? <div className="mt-5 flex min-w-0 flex-wrap gap-3 text-sm text-sf-heading/60">
          <span className="break-words rounded-full border border-sf-brown/15 bg-sf-surface/60 px-4 py-2">
            {products.length} producto{products.length === 1 ? "" : "s"}
          </span>
          <span className="break-words rounded-full border border-sf-olive/15 bg-sf-surface/60 px-4 py-2">
            Stock bajo:{" "}
            {
              products.filter(
                (product) =>
                  product.stock > 0 && product.stock <= LOW_STOCK_LIMIT,
              ).length
            }
          </span>
          <span className="break-words rounded-full border border-sf-brown/15 bg-sf-surface/60 px-4 py-2">
            Sin stock: {products.filter((product) => product.stock <= 0).length}
          </span>
        </div> : null}

        {productsResult.error ? null : products.length === 0 ? (
          <div className="mt-8 overflow-hidden rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-8 text-center shadow-sm">
            <h2 className="break-words text-2xl font-semibold">
              {isFiltered ? "Sin resultados" : "Sin productos"}
            </h2>
            <p className="mx-auto mt-3 max-w-xl break-words text-sm leading-6 text-sf-heading/60">
              {isFiltered
                ? "No encontramos productos con esos filtros. Proba ajustar la busqueda."
                : "Todavía no hay productos disponibles en este listado."}
            </p>
          </div>
        ) : selectedFilters.view!=="details" ? <div className="mt-6 grid gap-2">{pageProducts.map(product=>{const availability=product.component_offer?null:adminProductAvailability(product);const readOnly=availability?.historical===true;const internalHref=internalInventoryHref(product);return <article key={product.id} className="grid min-w-0 gap-3 rounded-2xl border border-sf-brown/15 bg-sf-surface p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
          <div className="flex min-w-0 items-center gap-3"><ProductThumbnail product={product}/><div className="min-w-0"><h2 className="break-words font-semibold">{product.name}</h2><p className="break-words text-xs text-sf-ink/60">{product.sku||"Sin SKU"}{product.component_offer?" · Combo":""}</p>{availability?<ProductAvailabilitySummary availability={availability} className="mt-1"/>:null}{catalogIssues(product).length?<p className="mt-1 text-xs font-semibold text-sf-brown">{catalogIssues(product).join(" · ")}</p>:null}<ListingQualityNote product={product}/></div></div>
          <div className="text-sm"><p>Lista: <strong>{formatMoney(product.price)}</strong></p><p>{product.component_offer?"Disponible":"Stock"}: <strong>{product.stock}</strong></p></div>
          {internalHref ? <Link href={internalHref} className="inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold text-sf-olive-strong underline">Inventario interno</Link> : readOnly?<span className="inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold text-sf-heading/60">Sólo lectura</span>:<Link href={`/admin/productos/${product.id}/editar`} className="inline-flex min-h-11 items-center justify-center rounded-full border border-sf-olive/30 px-4 text-sm font-semibold text-sf-olive-strong">Editar</Link>}
        </article>})}</div> : (
          <div className="mt-8 grid min-w-0 gap-4">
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
                  className="min-w-0 scroll-mt-4 overflow-hidden rounded-[1.75rem] border border-sf-brown/15 bg-sf-surface/70 p-5 text-sm shadow-sm"
                >
                  <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.9fr)] xl:items-start">
                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 gap-3">
                          <ProductThumbnail product={product} />
                          <div className="min-w-0">
                            <p className="max-w-full break-words text-lg font-semibold leading-snug">
                              {product.name}
                            </p>
                            <p
                              className="mt-1 break-words text-xs text-sf-heading/55"
                              title={`${product.categories?.name ?? "Sin categoría"} - ${product.slug}`}
                            >
                              <span className="break-words">
                                {product.categories?.name ?? "Sin categoría"}
                              </span>{" "}
                              - <span className="break-all">{product.slug}</span>
                            </p>
                            <p
                              className="mt-1 break-all text-xs text-sf-heading/45"
                              title={product.sku ?? undefined}
                            >
                              SKU: {product.sku || "-"}
                            </p>
                            {availability ? <ProductAvailabilitySummary availability={availability} className="mt-2" /> : null}
                          </div>
                        </div>

                        <div className="flex min-w-0 flex-wrap gap-2 sm:justify-end">
                          <span className="max-w-full break-words rounded-full border border-sf-brown/20 px-3 py-1 text-xs font-semibold text-sf-heading/70">
                            {availability?.statusLabel ?? STATUS_LABELS[product.status as keyof typeof STATUS_LABELS] ?? product.status}
                          </span>
                          {product.featured ? (
                            <span className="max-w-full break-words rounded-full bg-sf-olive px-3 py-1 text-xs font-semibold text-sf-on-deep">
                              Destacado
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <PriceBlock
                          label="Precio lista"
                          value={formatMoney(product.price)}
                        />
                        <PriceBlock
                          label="Transferencia/efectivo"
                          value={formatMoney(chargedCash)}
                          variant="highlight"
                        />
                        <PriceBlock
                          label="Costo"
                          value={formatMoney(product.cost)}
                        />
                        <PriceBlock
                          label="Margen"
                          value={formatMargin(product.cost, marginBasePrice)}
                          note={
                            "sobre precio de contado"
                          }
                        />
                      </div>
                    </div>

                    <div className="grid min-w-0 gap-3 overflow-hidden rounded-3xl border border-sf-brown/10 bg-sf-canvas/70 p-4">
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-sf-brown">
                            {product.component_offer ? "Disponible" : "Stock"}
                          </p>
                          <p className="mt-1 break-words text-lg font-semibold">
                            {product.stock} unidad
                            {product.stock === 1 ? "" : "es"}
                          </p>
                        </div>
                        <span
                          className={`max-w-full break-words rounded-full border px-3 py-1 text-xs font-semibold ${stockState.className}`}
                        >
                          {stockState.label}
                        </span>
                      </div>

                      {internalHref ? <Link href={internalHref} className="inline-flex min-h-11 items-center font-semibold text-sf-olive-strong underline">Inventario interno</Link> : null}
                      {readOnly ? <p className="break-words text-xs text-sf-heading/60">Identidad histórica: se conserva para pedidos, compras y movimientos; no admite edición, ajustes ni ventas nuevas.</p> : <div className="grid min-w-0 gap-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-sf-brown">
                          Acciones
                        </p>
                        <Link
                          href={`/admin/productos/${product.id}/editar`}
                          className="flex h-11 min-w-0 items-center justify-center rounded-2xl border border-sf-brown/25 px-4 text-center text-xs font-semibold text-sf-brown transition hover:border-sf-olive hover:text-sf-olive"
                        >
                          Editar
                        </Link>
                        {!product.component_offer ? <>
                        <form action={toggleProductFeatured} className="min-w-0">
                          <input type="hidden" name="productId" value={product.id} />
                          <input type="hidden" name="slug" value={product.slug} />
                          <input
                            type="hidden"
                            name="featured"
                            value={product.featured ? "false" : "true"}
                          />
                          <input type="hidden" name="returnTo" value={`${productsPath}#producto-${product.id}`} />
                          <PendingSubmitButton
                            pendingLabel="Procesando..."
                            className={
                              product.featured
                                ? "h-11 w-full min-w-0 rounded-2xl bg-sf-olive px-4 text-xs font-semibold text-sf-on-deep transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
                                : "h-11 w-full min-w-0 rounded-2xl border border-sf-olive/25 px-4 text-xs font-semibold text-sf-olive transition hover:border-sf-olive hover:bg-sf-olive/10 disabled:cursor-not-allowed disabled:opacity-60"
                            }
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
                            <input
                              type="hidden"
                              name="productId"
                              value={product.id}
                            />
                            <input type="hidden" name="slug" value={product.slug} />
                            <input
                              type="hidden"
                              name="returnTo"
                              value={`${productsPath}#producto-${product.id}`}
                            />
                            <PendingSubmitButton
                              pendingLabel="Archivando..."
                              confirmMessage={`¿Archivar «${product.name}»? Deja de verse en la web y en la venta nueva.`}
                              className="h-11 w-full min-w-0 rounded-2xl border border-sf-heading/15 px-4 text-xs font-semibold text-sf-heading/65 transition hover:border-sf-brown hover:text-sf-brown disabled:cursor-not-allowed disabled:opacity-60"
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
        {!productsResult.error ? <nav aria-label="Paginación de productos" className="mt-6 flex flex-wrap gap-4 text-sm font-semibold">{page>1?<Link className="inline-flex min-h-11 items-center underline" href={buildProductsUrl({...selectedFilters,page:String(page-1)})}>Anterior</Link>:null}{page*40<products.length?<Link className="inline-flex min-h-11 items-center underline" href={buildProductsUrl({...selectedFilters,page:String(page+1)})}>Siguiente</Link>:null}</nav>:null}
      </section>
    </main>
  );
}

