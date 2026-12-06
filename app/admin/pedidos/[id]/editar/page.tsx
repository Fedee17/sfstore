import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { CustomerOrderForm } from "@/components/admin/orders/customer-order-form";
import { requireAdminSession } from "@/lib/admin-session";
import { isCustomerOrderEditable } from "@/lib/orders/workflow";
import { getCustomerOrderById, listCustomerOrderProducts } from "@/services/customer-orders";

type EditOrderPageProps = { params: Promise<{ id: string }> };
export default async function EditCustomerOrderPage({ params }: EditOrderPageProps) {
  await requireAdminSession();
  const { id } = await params;
  const [order, products] = await Promise.all([getCustomerOrderById(id), listCustomerOrderProducts()]);
  if (!order) notFound();
  if (!isCustomerOrderEditable(order.status)) redirect(`/admin/pedidos/${order.id}`);
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className="mx-auto max-w-6xl px-4 py-8 sm:px-8"><Link href={`/admin/pedidos/${order.id}`} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver al pedido</Link><h1 className="mt-2 text-3xl font-semibold tracking-tight">Editar pedido</h1><p className="mt-1 text-sm text-sf-muted">El total no puede quedar debajo de lo ya pagado.</p><CustomerOrderForm products={products} order={order} /></section></main>;
}
