import { HistoricalDetail } from "@/components/admin/commercial-history-ui";
import { adminMoney } from "@/lib/admin/money";
import { getHistoricalCommercialRecord } from "@/services/commercial-history";
import Link from "next/link";
import {safeHistoryReturnPath} from "@/lib/admin/history-navigation";
import { notFound } from "next/navigation";

import { cancelPurchaseDraftAction } from "@/app/admin/compras/actions";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { ConfirmPurchaseForm } from "@/components/admin/purchases/confirm-purchase-form";
import { requireAdminSession } from "@/lib/admin-session";
import { getPurchaseById } from "@/services/purchases";
import { getPurchaseComposition, getComponentReceipt, listComponentRecipes } from "@/services/component-inventory";
import { ComponentCompositionForm } from "@/components/admin/purchases/component-composition-form";

const dateTimeFormatter = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
});
const statusLabels = {
  draft: "Borrador",
  confirmed: "Confirmada",
  cancelled: "Cancelada",
};
const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface";
const secondary = "inline-flex h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold";

type PurchaseDetailPageProps = { params: Promise<{ id: string }>; searchParams?:Promise<{returnTo?:string}> };

export default async function PurchaseDetailPage({ params, searchParams }: PurchaseDetailPageProps) {
  await requireAdminSession();
  const { id } = await params;
  const returnTo=safeHistoryReturnPath((await searchParams)?.returnTo,"purchases");
  const historical = await getHistoricalCommercialRecord("purchases",id);
  if(historical.purchase) return <HistoricalDetail purchase={historical.purchase} returnTo={returnTo}/>;
  const purchase = await getPurchaseById(id);

  if (!purchase) {
    notFound();
  }
  const recipes = purchase.status === "draft" ? await listComponentRecipes() : [];
  const recipe = recipes.find(r => purchase.purchase_items?.some(i => i.product_id === r.source_product));
  const composition = recipe ? await getPurchaseComposition(id) : null;
  const componentReceipt = purchase.status === "confirmed" ? await getComponentReceipt(id) : null;

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Link href={returnTo} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a compras</Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-semibold tracking-tight">{purchase.supplier_name_snapshot}</h1>
            <p className="mt-1 text-sm text-sf-muted">Fecha: {purchase.purchase_date}{purchase.confirmed_at ? ` · Confirmada el ${dateTimeFormatter.format(new Date(purchase.confirmed_at))}` : ""}</p>
            <p className="mt-2 text-xs"><span className="rounded-full bg-sf-olive-soft px-2.5 py-0.5 font-semibold text-sf-deep">{statusLabels[purchase.status]}</span></p>
          </div>
          {purchase.status === "draft" ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/compras/${purchase.id}/editar`} className={secondary + " text-sf-olive hover:border-sf-olive/40"}>Editar</Link>
              <form action={cancelPurchaseDraftAction}>
                <input type="hidden" name="purchaseId" value={purchase.id} />
                <PendingSubmitButton pendingLabel="Cancelando..." confirmMessage="¿Cancelar este borrador de compra?" className={secondary + " text-sf-danger hover:border-sf-danger/40 disabled:cursor-not-allowed disabled:opacity-60"}>Cancelar borrador</PendingSubmitButton>
              </form>
              <ConfirmPurchaseForm purchaseId={purchase.id} />
            </div>
          ) : null}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <section className={panel + " p-5"}><h2 className="text-sm text-sf-muted">Total</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(Number(purchase.total_cost))}</p></section>
          <section className={panel + " p-5"}><h2 className="text-sm text-sf-muted">Subtotal proveedor</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(Number(purchase.supplier_subtotal))}</p></section>
          <section className={panel + " p-5"}><h2 className="text-sm text-sf-muted">Envío</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(Number(purchase.shipping_cost))}</p></section>
        </div>
        <p className="mt-2 text-xs text-sf-muted">{purchase.total_units} unidades{purchase.notes ? ` · Notas: ${purchase.notes}` : ""}</p>

        {recipe ? <ComponentCompositionForm purchaseId={id} recipeId={recipe.id} quantity={purchase.purchase_items!.find(i => i.product_id === recipe.source_product)!.quantity} cc={composition?.cable_cc} lightning={composition?.cable_lightning}/> : null}
        {componentReceipt ? <section className={panel + " mt-6 grid gap-2 p-5 text-sm"}>
          <h2 className="text-lg font-semibold">Componentes recibidos · {componentReceipt.plan.physical_pieces} piezas físicas</h2>
          <p>La compra y los importes que figuran debajo conservan el registro original. El envío fue reclasificado entre las piezas; no se cobró nuevamente.</p>
          {componentReceipt.plan.allocations.map(a => <p key={a.key}>{a.key === "head" ? "Cabezales" : a.key === "cable-c-c" ? "Cables USB-C a USB-C" : a.key === "cable-c-lightning" ? "Cables USB-C a Lightning" : "Otros artículos de la compra"}: {a.quantity} · costo total del lote {adminMoney(a.total_cents / 100)} · residual de redondeo {adminMoney(a.residual_cents / 100)}</p>)}
          <p className="break-all text-xs text-sf-muted">Operación auditable: {componentReceipt.operation_key}</p>
        </section> : null}
        <h2 className="mt-8 text-lg font-semibold">Productos</h2>
        <ul className={panel + " mt-3 overflow-hidden"}>
          {(purchase.purchase_items ?? []).map((item) => (
            <li key={item.id} className="grid min-w-0 gap-2 border-t border-sf-border/70 px-4 py-3.5 text-sm first:border-t-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-4">
              <div className="min-w-0">
                <p className="break-words font-semibold">{item.product_name_snapshot}</p>
                <p className="text-sf-muted">{item.sku_snapshot ?? item.product_slug_snapshot} · {item.quantity} unidades</p>
              </div>
              <div className="grid gap-0.5">
                {([["Costo proveedor unitario", item.unit_purchase_cost], ["Subtotal proveedor", item.supplier_line_total], ["Envío asignado", item.allocated_shipping_total], ["Costo efectivo unitario", item.effective_unit_cost], ["Total efectivo", item.effective_line_total]] as const).map(([label, value]) => <span key={label} className="flex justify-between gap-3 md:justify-end"><span className="text-sf-muted">{label}</span><strong>{adminMoney(Number(value))}</strong></span>)}
                {purchase.status === "confirmed" && purchase.total_units === 29 && purchase.purchase_items?.length === 2 && item.quantity === 20 && /cargador/i.test(item.product_name_snapshot) && purchase.purchase_items.some(other => other.id !== item.id && other.quantity === 9 && /vape/i.test(other.product_name_snapshot)) ? <Link className="mt-1 inline-flex min-h-11 items-center font-semibold text-sf-olive underline md:justify-end" href={`/admin/compras/${purchase.id}/componentes?line=${item.id}`}>Simular desglose de cargadores · solo lectura</Link> : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
