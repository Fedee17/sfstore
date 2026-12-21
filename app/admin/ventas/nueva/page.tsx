import Link from "next/link";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { StoreSaleForm } from "@/components/admin/sales/store-sale-form";
import { requireAdminSession } from "@/lib/admin-session";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { listStoreSaleProducts } from "@/services/store-sales";
import { listComponentRecipes } from "@/services/component-inventory";

export default async function NewStoreSalePage({ searchParams }: { searchParams?: Promise<{ product?: string }> }) {
  await requireAdminSession();
  const [products, recipes] = await Promise.all([listStoreSaleProducts(), listComponentRecipes()]);
  const requested = (await searchParams)?.product;
  const initialProductId = products.find(product => product.id === requested && product.stock > 0 && Number(product.price) > 0)?.id;

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <Link href="/admin/ventas" className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90" />Volver a ventas</Link>
    <h1 className={adminUi.title + " mt-1"}>Nueva venta</h1>
    {requested && !initialProductId ? <p role="alert" className={dangerNote + " mt-4"}>Ese producto no está disponible para vender. Revisá el catálogo actualizado.</p> : null}
    <StoreSaleForm products={products} recipes={recipes} initialProductId={initialProductId} initialSaleDate={commercialDate(new Date().toISOString())} />
  </section></main>;
}
