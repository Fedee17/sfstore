import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { ProductList } from "@/components/admin/products/product-list";
import { requireAdminSession } from "@/lib/admin-session";
import { filterProducts, parseProductListOptions, productReadFilters, productRow, type ProductListParams } from "@/lib/admin/product-list";
import { isKnownFixture } from "@/lib/commercial-reporting/evidence";
import { getAdminCategories, getAdminProductPublications } from "@/services/admin";

// Outcomes of «Cambiar estado», which returns here with the list as it was.
const BULK_ERRORS: Record<string, string> = {
  invalid: "La selección no es válida. No se cambió nada.",
  read: "No pudimos leer los productos. No se cambió nada.",
  changed: "Algunos productos cambiaron desde la vista previa. No se cambió nada: revisá la lista de nuevo.",
  write: "No se pudo guardar el cambio. No se cambió nada.",
};

function bulkOutcome(params: ProductListParams) {
  const one = (key: string) => { const value = params[key]; return Array.isArray(value) ? value[0] : value; };
  const error = BULK_ERRORS[one("error") ?? ""];
  if (error) return { error };
  const done = Number(one("done")), of = Number(one("of"));
  if (!Number.isSafeInteger(done) || !Number.isSafeInteger(of) || of < 1 || done < 0 || done > of) return null;
  return { done: `${done === 1 ? "Se cambió" : "Se cambiaron"} ${done} de ${of} ${of === 1 ? "producto" : "productos"}.${done < of ? " Los demás cambiaron mientras tanto: revisalos en la lista." : ""}` };
}

export default async function AdminProductsPage({ searchParams }: { searchParams?: Promise<ProductListParams> }) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const options = parseProductListOptions(params);
  const [productsResult, categoriesResult] = await Promise.all([
    getAdminProductPublications(productReadFilters(options)),
    getAdminCategories(),
  ]);
  const { products, counts } = filterProducts(productsResult.data ?? [], options);
  const categories = (categoriesResult.data ?? []).filter(category => !isKnownFixture("category", category.id)).map(category => ({ id: category.id, name: category.name }));
  const outcome = bulkOutcome(params);
  const openParam = params.producto;
  const openId = (Array.isArray(openParam) ? openParam[0] : openParam) ?? null;
  const returnQuery = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => ["done", "of", "error", "producto"].includes(key) ? [] : (Array.isArray(value) ? value : [value ?? ""]).map(item => [key, item]))).toString();

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className={adminUi.title}>Productos</h1>
      <Link href="/admin/productos/nuevo" className={adminUi.primary}>Nuevo producto</Link>
    </header>
    {productsResult.error || categoriesResult.error ? <p role="alert" className={dangerNote + " mt-6 wrap-anywhere"}>{productsResult.error ?? categoriesResult.error}</p> : null}
    {outcome?.error ? <p role="alert" className={dangerNote + " mt-6"}>{outcome.error}</p> : null}
    {outcome?.done ? <p role="status" className="mt-6 rounded-2xl bg-sf-success-soft px-4 py-3 font-medium text-sf-success">{outcome.done}</p> : null}
    {productsResult.error ? null : <ProductList rows={products.map(productRow)} options={options} counts={counts} categories={categories} openId={openId} returnQuery={returnQuery} outcome={outcome?.error ?? outcome?.done ?? ""} />}
  </section></main>;
}
