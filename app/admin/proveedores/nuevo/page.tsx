import Link from "next/link";

import { createSupplierAdminAction } from "@/app/admin/proveedores/actions";
import { AdminNav } from "@/components/admin/admin-nav";
import { SupplierForm } from "@/components/admin/suppliers/supplier-form";
import { requireAdminSession } from "@/lib/admin-session";

export default async function NewSupplierPage() {
  await requireAdminSession();

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <Link href="/admin/proveedores" className="text-sm font-semibold text-sf-brown">Volver a proveedores</Link>
        <h1 className="mt-4 text-4xl font-semibold">Nuevo proveedor</h1>
        <p className="mt-2 text-sm text-sf-heading/60">Solo el nombre es obligatorio. Podés completar los datos de contacto ahora o más adelante.</p>
        <SupplierForm action={createSupplierAdminAction} />
      </section>
    </main>
  );
}
