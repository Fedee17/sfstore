import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { PurchaseDraftForm } from "@/components/admin/purchases/purchase-draft-form";
import { requireAdminSession } from "@/lib/admin-session";
import { getAdminCategories } from "@/services/admin";
import {
  getPurchaseById,
  listPurchaseProducts,
  listSupplierProductHistory,
} from "@/services/purchases";
import { listSelectableSuppliers } from "@/services/suppliers";

type EditPurchasePageProps = { params: Promise<{ id: string }> };

export default async function EditPurchasePage({ params }: EditPurchasePageProps) {
  await requireAdminSession();
  const { id } = await params;
  const [purchase, categoriesResult] = await Promise.all([
    getPurchaseById(id),
    getAdminCategories(),
  ]);

  if (!purchase) {
    notFound();
  }

  if (purchase.status !== "draft") {
    redirect(`/admin/compras/${purchase.id}`);
  }

  const [suppliers, products, history] = await Promise.all([
    listSelectableSuppliers(purchase.supplier_id),
    listPurchaseProducts(
      (purchase.purchase_items ?? []).map((item) => item.product_id),
    ),
    listSupplierProductHistory(),
  ]);

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className={adminUi.screen}>
        <Link href={`/admin/compras/${purchase.id}`} className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a la compra</Link>
        <h1 className={adminUi.title + " mt-1"}>Editar borrador de compra</h1>
        <PurchaseDraftForm
          suppliers={suppliers}
          products={products}
          categories={(categoriesResult.data ?? []).filter(
            (category) => category.is_active,
          )}
          purchase={purchase}
          history={history}
        />
      </section>
    </main>
  );
}
