import Link from "next/link";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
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
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Link href="/admin/productos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a productos</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Nuevo producto</h1>
        {categoriesResult.error ? (
          <div role="alert" className="mt-6 rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">
            {categoriesResult.error}
          </div>
        ) : null}
        <ProductForm
          action={createProduct}
          categories={categories}
          submitLabel="Crear producto"
        />
      </section>
    </main>
  );
}
