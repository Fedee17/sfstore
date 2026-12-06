import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { PurchaseDraftForm } from "@/components/admin/purchases/purchase-draft-form";
import { requireAdminSession } from "@/lib/admin-session";
import { getAdminCategories } from "@/services/admin";
import {
  getPurchaseById,
  listPurchaseProducts,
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

  const [suppliers, products] = await Promise.all([
    listSelectableSuppliers(purchase.supplier_id),
    listPurchaseProducts(
      (purchase.purchase_items ?? []).map((item) => item.product_id),
    ),
  ]);

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Link href={`/admin/compras/${purchase.id}`} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a la compra</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Editar borrador</h1>
        <p className="mt-1 text-sm text-sf-muted">Los totales se recalculan al guardar.</p>
        <PurchaseDraftForm
          suppliers={suppliers}
          products={products}
          categories={(categoriesResult.data ?? []).filter(
            (category) => category.is_active,
          )}
          purchase={purchase}
        />
      </section>
    </main>
  );
}
