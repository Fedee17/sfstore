import Link from "next/link";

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
      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <Link href="/admin/ventas" className="text-sm font-semibold text-sf-brown">Volver a ventas</Link>
        <h1 className="mt-4 text-4xl font-semibold">Nueva venta local</h1>
        <p className="mt-2 text-sm text-sf-heading/60">El stock se descuenta recién cuando el pago queda completo.</p>
        {requested && !initialProductId ? <p role="alert" className="mt-4 text-sm text-sf-brown">Ese producto no está disponible para vender. Revisá el catálogo actualizado.</p> : null}
        <StoreSaleForm products={products} recipes={recipes} initialProductId={initialProductId} initialSaleDate={commercialDate(new Date().toISOString())} />
      </section>
    </main>
  );
}
