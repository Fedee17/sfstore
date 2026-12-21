import Link from "next/link";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { PurchaseDraftForm } from "@/components/admin/purchases/purchase-draft-form";
import { requireAdminSession } from "@/lib/admin-session";
import { isUuid } from "@/lib/checkout/contract";
import { preselectedSupplierId } from "@/lib/purchases/draft-form";
import { getAdminCategories } from "@/services/admin";
import { listPurchaseProducts, listSupplierProductHistory } from "@/services/purchases";
import { listActiveSuppliers } from "@/services/suppliers";

type NewPurchasePageProps = {
  searchParams?: Promise<{ proveedor?: string | string[] }>;
};

export default async function NewPurchasePage({ searchParams }: NewPurchasePageProps) {
  await requireAdminSession();
  const [suppliers, products, history, categoriesResult, params] = await Promise.all([
    listActiveSuppliers(),
    listPurchaseProducts(),
    listSupplierProductHistory(),
    getAdminCategories(),
    searchParams,
  ]);
  const categories = (categoriesResult.data ?? []).filter(
    (category) => category.is_active,
  );
  // «Nueva compra» from a supplier window arrives with ?proveedor=<id>: only a known, active one is preselected.
  const requested = params?.proveedor;
  const initialSupplierId = preselectedSupplierId(isUuid(requested) ? requested : "", suppliers);

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className={adminUi.screen}>
        <Link href="/admin/compras" className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a compras</Link>
        <h1 className={adminUi.title + " mt-1"}>Nueva compra</h1>
        {requested && !initialSupplierId ? <p role="alert" className={dangerNote + " mt-4"}>Ese proveedor no existe o está inactivo. Elegí uno de la lista.</p> : null}
        <PurchaseDraftForm
          suppliers={suppliers}
          products={products}
          categories={categories}
          initialSupplierId={initialSupplierId}
          history={history}
        />
      </section>
    </main>
  );
}
