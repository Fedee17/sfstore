import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { InventoryAdjustmentForm } from "@/components/admin/products/inventory-adjustment-form";
import { requireAdminSession } from "@/lib/admin-session";
import { canonicalHistoricalSlug, internalInventoryHref } from "@/lib/admin/internal-inventory";
import { getInternalInventory } from "@/services/internal-inventory";
import { InternalInventoryForm } from "./inventory-form";

export default async function InternalInventoryPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdminSession();
  const { slug } = await params;
  if (!/^historical-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) notFound();
  const inventory = await getInternalInventory(slug);
  if (!inventory) notFound();
  if (inventory.released && inventory.product) redirect(`/admin/productos/${inventory.product.id}/editar`);
  const href = internalInventoryHref(inventory.source);
  if (!href) notFound();
  if (canonicalHistoricalSlug(slug) !== slug) redirect(href);
  const { product, source } = inventory;

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen + " max-w-2xl"}>
      <Link href={`/admin/inventario?search=${encodeURIComponent(source.name)}`} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-[.9375rem] font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a Stock</Link>
      <h1 className={adminUi.title + " mt-1 wrap-anywhere"}>{source.name}</h1>
      <p className="mt-1 text-sf-muted">Ficha interna · No se ve en la tienda ni se puede vender</p>
      {product ? <>
        <p className="mt-6 text-sf-muted">Stock actual</p>
        <p className="mt-1 text-[2.5rem] leading-none font-bold tracking-[-.04em] tabular-nums">{product.stock}</p>
        <section aria-labelledby="interno-ajuste" className="mt-7">
          <h2 id="interno-ajuste" className="mb-2.5 font-semibold">Ajustar stock</h2>
          <InventoryAdjustmentForm productId={product.id} productName={product.name} productSlug={product.slug} currentStock={product.stock} />
        </section>
        <p className="mt-5"><Link href={`/admin/inventario?view=movements&product=${encodeURIComponent(product.id)}`} className={adminUi.link}>Ver movimientos</Link></p>
        <More title="Registrar una venta ya hecha" className="mt-6">
          <p className="mb-3 text-[.9375rem] text-sf-muted">Sólo si esa unidad ya está descontada: esta venta no cambia el stock.</p>
          <InternalInventoryForm slug={slug} href={href} request={randomUUID()} />
        </More>
      </> : <section aria-labelledby="interno-inicial" className="mt-7">
        <h2 id="interno-inicial" className="mb-2.5 font-semibold">Cargar stock inicial</h2>
        <InternalInventoryForm slug={slug} href={href} />
      </section>}
    </section>
  </main>;
}
