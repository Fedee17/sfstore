import Link from "next/link";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { StoreSaleForm } from "@/components/admin/sales/store-sale-form";
import { requireAdminSession } from "@/lib/admin-session";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { listStoreSaleProducts } from "@/services/store-sales";
import { listComponentRecipes } from "@/services/component-inventory";

export default async function NewStoreSalePage({searchParams}:{searchParams?:Promise<{product?:string}>}) {
  await requireAdminSession();
  const [products, recipes] = await Promise.all([listStoreSaleProducts(), listComponentRecipes()]);
  const requested = (await searchParams)?.product;
  const initialProductId = products.find(product => product.id === requested && product.stock > 0 && Number(product.price) > 0)?.id;

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Link href="/admin/ventas" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a ventas</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Nueva venta local</h1>
        <p className="mt-1 text-sm text-sf-muted">El stock se descuenta recién cuando el pago queda completo.</p>
        {requested && !initialProductId ? <p role="alert" className="mt-4 text-sm font-semibold text-sf-danger">Ese producto no está disponible para vender. Revisá el catálogo actualizado.</p> : null}
        <StoreSaleForm products={products} recipes={recipes} initialProductId={initialProductId} initialSaleDate={commercialDate(new Date().toISOString())} />
      </section>
    </main>
  );
}
