import Link from "next/link";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { ProductForm } from "@/components/admin/products/product-form";
import { requireAdminSession } from "@/lib/admin-session";
import { getAdminCategories } from "@/services/admin";
import { createProduct } from "../actions";

export default async function NewProductPage() {
  await requireAdminSession();
  const categoriesResult = await getAdminCategories();
  const categories = categoriesResult.data ?? [];

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className={adminUi.screen}>
        <Link href="/admin/productos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a productos</Link>
        <h1 className={`mt-2 ${adminUi.title}`}>Nuevo producto</h1>
        {categoriesResult.error ? (
          // Fail-closed: without categories the product cannot be created, so there is no form to fill in vain.
          <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sf-danger-soft px-4 py-3 text-sf-danger">
            <p>{categoriesResult.error}</p>
            <Link href="/admin/productos/nuevo" className={adminUi.secondary}>Reintentar</Link>
          </div>
        ) : (
          <ProductForm
            action={createProduct}
            categories={categories}
            submitLabel="Crear producto"
          />
        )}
      </section>
    </main>
  );
}
