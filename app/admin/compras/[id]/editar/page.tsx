import Link from "next/link";
import { notFound, redirect } from "next/navigation";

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
      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <Link href={`/admin/compras/${purchase.id}`} className="text-sm font-semibold text-sf-brown">Volver al detalle</Link>
        <h1 className="mt-4 text-4xl font-semibold">Editar borrador</h1>
        <p className="mt-2 text-sm text-sf-heading/60">Los totales se recalculan en el servidor al guardar.</p>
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
