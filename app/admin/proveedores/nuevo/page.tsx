import Link from "next/link";

import { createSupplierAdminAction } from "@/app/admin/proveedores/actions";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { SupplierForm } from "@/components/admin/suppliers/supplier-form";
import { requireAdminSession } from "@/lib/admin-session";

export default async function NewSupplierPage() {
  await requireAdminSession();

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <Link href="/admin/proveedores" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a proveedores</Link>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Nuevo proveedor</h1>
      <p className="mt-1 text-sm text-sf-muted">Solo el nombre es obligatorio.</p>
      <SupplierForm action={createSupplierAdminAction} />
    </section>
  </main>;
}
