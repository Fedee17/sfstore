import Link from "next/link";

import { createSupplierAction } from "@/app/admin/compras/actions";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { PurchaseDraftForm } from "@/components/admin/purchases/purchase-draft-form";
import { requireAdminSession } from "@/lib/admin-session";
import { getAdminCategories } from "@/services/admin";
import {
  listPurchaseProducts,
} from "@/services/purchases";
import { listActiveSuppliers } from "@/services/suppliers";

type NewPurchasePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function NewPurchasePage({ searchParams }: NewPurchasePageProps) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const [suppliers, products, categoriesResult] = await Promise.all([
    listActiveSuppliers(),
    listPurchaseProducts(),
    getAdminCategories(),
  ]);
  const categories = (categoriesResult.data ?? []).filter(
    (category) => category.is_active,
  );

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Link href="/admin/compras" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a compras</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Nueva compra</h1>
        <p className="mt-1 text-sm text-sf-muted">Se guarda como borrador: no cambia stock ni costos.</p>

        <details
          open={suppliers.length === 0}
          className="mt-6 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5"
        >
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-sf-olive">Agregar proveedor</summary>
          {params.supplierCreated ? (
            <p role="status" className="mt-3 rounded-xl bg-sf-success-soft px-3 py-2 text-sm font-semibold text-sf-success">Proveedor creado.</p>
          ) : null}
          {params.supplierExisting ? (
            <p role="status" className="mt-3 rounded-xl bg-sf-success-soft px-3 py-2 text-sm font-semibold text-sf-success">Ese proveedor ya existía y se reutilizó.</p>
          ) : null}
          <form action={createSupplierAction} className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
            <label className="grid min-w-0 gap-2 text-sm font-semibold">
              Nombre
              <input name="name" required className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
            </label>
            <label className="grid min-w-0 gap-2 text-sm font-semibold">
              Notas
              <input name="notes" className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
            </label>
            <PendingSubmitButton
              pendingLabel="Creando..."
              className="inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Crear proveedor
            </PendingSubmitButton>
          </form>
        </details>

        <PurchaseDraftForm
          suppliers={suppliers}
          products={products}
          categories={categories}
        />
      </section>
    </main>
  );
}
