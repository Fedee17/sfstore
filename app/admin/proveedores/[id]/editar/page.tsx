import Link from "next/link";
import { notFound } from "next/navigation";

import { updateSupplierAdminAction } from "@/app/admin/proveedores/actions";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { SupplierForm } from "@/components/admin/suppliers/supplier-form";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupplierById } from "@/services/suppliers";

type EditSupplierPageProps = { params: Promise<{ id: string }> };

export default async function EditSupplierPage({ params }: EditSupplierPageProps) {
  await requireAdminSession();
  const { id } = await params;
  const supplier = await getSupplierById(id);
  if (!supplier) notFound();

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <Link href={`/admin/proveedores/${supplier.id}`} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver al proveedor</Link>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Editar proveedor</h1>
      <p className="mt-1 text-sm text-sf-muted">Las compras anteriores conservan el nombre con que se registraron.</p>
      <SupplierForm action={updateSupplierAdminAction} supplier={supplier} />
    </section>
  </main>;
}
