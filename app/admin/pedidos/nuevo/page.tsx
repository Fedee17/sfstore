import Link from "next/link";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { CustomerOrderForm } from "@/components/admin/orders/customer-order-form";
import { requireAdminSession } from "@/lib/admin-session";
import { listCustomerOrderProducts } from "@/services/customer-orders";

export default async function NewCustomerOrderPage() {
  await requireAdminSession();
  const products = await listCustomerOrderProducts();
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}><Link href="/admin/pedidos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a encargos</Link><h1 className={adminUi.title}>Nuevo encargo</h1><CustomerOrderForm products={products} /></section></main>;
}
