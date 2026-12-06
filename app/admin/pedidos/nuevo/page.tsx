import Link from "next/link";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { CustomerOrderForm } from "@/components/admin/orders/customer-order-form";
import { requireAdminSession } from "@/lib/admin-session";
import { listCustomerOrderProducts } from "@/services/customer-orders";

export default async function NewCustomerOrderPage() {
  await requireAdminSession();
  const products = await listCustomerOrderProducts();
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className="mx-auto max-w-6xl px-4 py-8 sm:px-8"><Link href="/admin/pedidos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a pedidos</Link><h1 className="mt-2 text-3xl font-semibold tracking-tight">Nuevo pedido</h1><p className="mt-1 text-sm text-sf-muted">Registrá el acuerdo con el cliente.</p><CustomerOrderForm products={products} /></section></main>;
}
