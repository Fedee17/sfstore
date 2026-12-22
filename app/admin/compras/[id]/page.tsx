import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { Facts, RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import { ComponentCompositionForm } from "@/components/admin/purchases/component-composition-form";
import { CancelPurchaseDraft, ConfirmPurchaseBar, type ConfirmSummary } from "@/components/admin/purchases/confirm-purchase-form";
import { ForgetDraftSnapshot } from "@/components/admin/purchases/forget-draft-snapshot";
import { HistoricalPurchase } from "@/components/admin/purchases/historical-purchase";
import { requireAdminSession } from "@/lib/admin-session";
import { adminMoney } from "@/lib/admin/money";
import { safeHistoryReturnPath } from "@/lib/admin/history-navigation";
import { chargerSplitLine, purchaseBlockMessage, purchasePreview, type CostChange, type PriceChange } from "@/lib/admin/purchase-view";
import { getHistoricalCommercialRecord } from "@/services/commercial-history";
import { getComponentReceipt, listComponentRecipes } from "@/services/component-inventory";
import { getPurchaseDraftState } from "@/services/purchase-detail";
import { getPurchaseById, type Purchase, type PurchaseItem } from "@/services/purchases";

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
const money = (value: number | string) => adminMoney(Number(value));
const day = (value: string) => new Intl.DateTimeFormat("es-AR", { timeZone: "UTC" }).format(new Date(value.slice(0, 10) + "T12:00:00Z"));
const pieceNames: Record<string, string> = { head: "Cabezales", "cable-c-c": "Cables USB-C a USB-C", "cable-c-lightning": "Cables USB-C a Lightning", other: "Otros productos de la compra" };
const statusTags = { draft: ["Sin confirmar", "bg-sf-warning-soft text-sf-warning"], confirmed: null, cancelled: ["Cancelada", "bg-sf-danger-soft text-sf-danger"] } as const;

/** «6 unidades a $ 41.000 + $ 800 de envío»: what the supplier charged and the shipping each one carries. */
function bought(item: PurchaseItem) {
  const shipping = Number(item.allocated_shipping_per_unit);
  return `${count(item.quantity, "unidad", "unidades")} a ${money(item.unit_purchase_cost)}${shipping > 0 ? ` + ${money(shipping)} de envío` : ""}`;
}

function CostCell({ cost }: { cost: CostChange }) {
  if (cost.kind === "pieces") return <span className="text-sf-muted">Se reparte entre cabezal y cable</span>;
  if (cost.kind === "unknown") return <span className="text-sf-muted">No se pudo leer</span>;
  const after = <span className="block font-semibold">{adminMoney(cost.after / 100)}</span>;
  if (cost.kind === "same") return <>{after}<span className="block text-sm text-sf-muted">no cambia</span></>;
  if (cost.kind === "first") return <>{after}<span className="block text-sm text-sf-muted">primer costo</span></>;
  return <>{after}<span className="block text-sm text-sf-warning">antes {adminMoney(cost.before / 100)}, {cost.kind === "up" ? "sube" : "baja"} {cost.percent}%</span></>;
}

/** The sale prices the confirmation leaves: cash and list, and what they were when they move. */
function PriceCell({ price, pieces }: { price: PriceChange | null; pieces: boolean }) {
  if (!price) return <span className="text-sf-muted">{pieces ? "Sigue el costo de cada pieza" : "No se pudo leer"}</span>;
  if (price.kind === "manual") return <span className="text-sf-muted">Precio manual, no cambia</span>;
  const [cash, list] = price.kind === "same" ? [price.cash, price.list] : [price.cashAfter, price.listAfter];
  const now = <><span className="block font-semibold">{money(cash)} contado</span><span className="block">{money(list)} lista</span></>;
  if (price.kind === "same") return <>{now}<span className="block text-sm text-sf-muted">no cambia</span></>;
  const before = price.cashBefore === null || price.listBefore === null ? "sin precio" : `${money(price.cashBefore)} y ${money(price.listBefore)}`;
  return <>{now}<span className="block text-sm text-sf-warning">antes {before}</span></>;
}

function Head({ purchase, returnTo, actions, line }: { purchase: Purchase; returnTo: string; actions?: ReactNode; line: string }) {
  const tag = statusTags[purchase.status];
  return <>
    <Link href={returnTo} className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-sf-muted hover:text-sf-heading"><AdminIcon name="chevron" className="size-4 rotate-90" />Volver a compras</Link>
    <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className={adminUi.title + " wrap-anywhere"}>{purchase.supplier_name_snapshot?.trim() || "Proveedor sin nombre"}</h1>
        {tag ? <span className={adminUi.tag + " mt-1.5 " + tag[1]}>{tag[0]}</span> : null}
        <p className="mt-1.5 text-sf-muted">{line}</p>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
    <p className="mt-6 text-[2.5rem] leading-none font-bold tracking-[-.04em] tabular-nums">{money(purchase.total_cost)}</p>
    <p className="mt-1.5 text-sf-muted">Proveedor {money(purchase.supplier_subtotal)}{Number(purchase.shipping_cost) > 0 ? ` + envío ${money(purchase.shipping_cost)}` : ", sin envío"}</p>
    {purchase.notes?.trim() ? <p className="mt-3 wrap-anywhere">Nota: {purchase.notes}</p> : null}
  </>;
}

async function Draft({ purchase, returnTo, saved }: { purchase: Purchase; returnTo: string; saved: boolean }) {
  const items = purchase.purchase_items ?? [];
  const [state, recipes] = await Promise.all([getPurchaseDraftState(purchase.id, items.map(item => item.product_id)), listComponentRecipes()]);
  const recipe = recipes.find(row => items.some(item => item.product_id === row.source_product));
  const preview = purchasePreview({ items, products: state.products, recipeSources: state.recipeSources, hasComposition: Boolean(state.composition) });
  const byKind = (kind: CostChange["kind"]) => preview.lines.filter(line => line.cost.kind === kind).map(line => line.product_name_snapshot);
  const summary: ConfirmSummary = {
    total: money(purchase.total_cost), units: preview.units, changedCosts: preview.changedCosts, pieces: preview.components,
    blocks: preview.blocks.map(purchaseBlockMessage), up: byKind("up"), down: byKind("down"), first: byKind("first"), same: byKind("same"),
    prices: preview.lines.filter(line => line.price?.kind === "changes").map(line => line.product_name_snapshot),
  };
  const line = `${day(purchase.purchase_date)} · ${count(items.length, "producto", "productos")} · ${count(preview.units, "unidad", "unidades")}`;

  return <>
    {saved ? <ForgetDraftSnapshot purchaseId={purchase.id} /> : null}
    {saved ? <p role="status" className="mb-4 rounded-2xl bg-sf-success-soft px-4 py-3 font-semibold text-sf-success">Borrador guardado. Revisá qué cambia y confirmalo cuando llegue la mercadería.</p> : null}
    <Head purchase={purchase} returnTo={returnTo} line={line} actions={<>
      <Link href={`/admin/compras/${purchase.id}/editar`} className={adminUi.secondary}>Editar</Link>
      <CancelPurchaseDraft purchaseId={purchase.id} supplier={purchase.supplier_name_snapshot} total={money(purchase.total_cost)} units={purchase.total_units} />
    </>} />
    {recipe ? <ComponentCompositionForm purchaseId={purchase.id} recipeId={recipe.id} quantity={items.find(item => item.product_id === recipe.source_product)!.quantity} cc={state.composition?.cable_cc} lightning={state.composition?.cable_lightning} /> : null}
    <section aria-labelledby="cambios" className="mt-8">
      <h2 id="cambios" className={adminUi.subtitle}>Qué cambia al confirmar</h2>
      <div role="table" aria-labelledby="cambios" className="mt-3">
        <div role="row" className="hidden grid-cols-[minmax(0,1fr)_5rem_10rem_11rem] gap-4 border-b border-sf-border px-1 pb-2 text-[.9375rem] text-sf-muted sm:grid">
          <span role="columnheader">Producto</span><span role="columnheader">Stock</span><span role="columnheader">Costo por unidad</span><span role="columnheader">Precio de venta</span>
        </div>
        {preview.lines.map(item => <div role="row" key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-b border-sf-border px-1 py-3.5 sm:grid-cols-[minmax(0,1fr)_5rem_10rem_11rem]">
          <span role="cell" className="col-span-2 min-w-0 sm:col-span-1"><span className="block font-semibold wrap-anywhere">{item.product_name_snapshot}</span><span className="block text-[.9375rem] text-sf-muted">{bought(item)}</span></span>
          <span role="cell" className="tabular-nums">{item.stockAfter === null ? <span className="text-sf-muted">Stock sin leer</span> : <><span className="block font-semibold">{item.stockAfter}</span><span className="block text-sm text-sf-muted">había {item.stockBefore}</span></>}</span>
          <span role="cell" className="text-right tabular-nums sm:text-left"><CostCell cost={item.cost} /></span>
          <span role="cell" className="col-span-2 tabular-nums sm:col-span-1"><span className="text-[.9375rem] text-sf-muted sm:hidden">Precio de venta: </span><PriceCell price={item.price} pieces={preview.components} /></span>
        </div>)}
      </div>
      <p className="mt-3 text-[.9375rem] text-sf-muted">{preview.components ? "Al confirmar, los cargadores entran como cabezal y cable por separado, con el envío repartido entre las piezas." : "El costo nuevo incluye el envío y reemplaza al anterior, no se promedia. Los productos con % de ganancia toman el precio que sale de ese costo."}</p>
    </section>
    <ConfirmPurchaseBar purchaseId={purchase.id} summary={summary} />
  </>;
}

async function Settled({ purchase, returnTo, notice }: { purchase: Purchase; returnTo: string; notice?: string }) {
  const items = purchase.purchase_items ?? [];
  const receipt = purchase.status === "confirmed" ? await getComponentReceipt(purchase.id) : null;
  const split = purchase.status === "confirmed" ? chargerSplitLine(purchase) : null;
  const when = purchase.status === "confirmed" && purchase.confirmed_at ? ` · Confirmada el ${day(purchase.confirmed_at)}` : purchase.cancelled_at ? ` · Cancelada el ${day(purchase.cancelled_at)}` : "";

  return <>
    {notice ? <p role="status" className="mb-4 rounded-2xl bg-sf-success-soft px-4 py-3 font-semibold text-sf-success">
      {notice === "ya-estaba" ? "Ya estaba confirmada, no se duplicó el stock." : `Compra confirmada. Entraron ${count(purchase.total_units, "unidad", "unidades")} al stock y se actualizaron los costos.`}
    </p> : null}
    <Head purchase={purchase} returnTo={returnTo} line={`${day(purchase.purchase_date)} · ${count(purchase.total_units, "unidad", "unidades")}${when}`} />
    <section aria-labelledby="productos" className="mt-8">
      <h2 id="productos" className={adminUi.subtitle}>Productos</h2>
      <ul className={adminUi.list + " mt-3"}>{items.map(item => <li key={item.id} className={rowItem}>
        <PanelButton panel={"linea-" + item.id} className={rowClass}>
          <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{item.product_name_snapshot}</span><span className="block text-[.9375rem] text-sf-muted">{bought(item)}</span></span>
          <RowFigure amount={money(item.effective_unit_cost)} detail="cada uno" />
        </PanelButton>
      </li>)}</ul>
      {items.map(item => <SidePanel key={item.id} id={"linea-" + item.id} title={item.product_name_snapshot} subtitle={count(item.quantity, "unidad", "unidades")}>
        <Facts rows={[
          ["Código", item.sku_snapshot ?? item.product_slug_snapshot],
          ["Precio del proveedor", money(item.unit_purchase_cost), "cada uno"],
          ["Subtotal del proveedor", money(item.supplier_line_total)],
          ["Envío asignado", money(item.allocated_shipping_total)],
          ["Costo con envío, cada uno", money(item.effective_unit_cost)],
          ["Total con envío", money(item.effective_line_total)],
        ]} />
      </SidePanel>)}
    </section>
    {receipt ? <More className="mt-6" title={`Piezas que entraron al stock (${receipt.plan.physical_pieces})`}>
      <Facts rows={receipt.plan.allocations.map(piece => [pieceNames[piece.key] ?? piece.key, count(piece.quantity, "unidad", "unidades"), `costo del lote ${adminMoney(piece.total_cents / 100)}`])} />
      <p className="mt-3 text-[.9375rem] text-sf-muted">El envío se repartió entre las piezas, no se cobró de nuevo.</p>
    </More> : null}
    {split ? <p className="mt-6"><Link href={`/admin/compras/${purchase.id}/componentes?line=${split}`} className={adminUi.link}>Ver cuánto costó cada pieza</Link></p> : null}
  </>;
}

export default async function PurchaseDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ returnTo?: string; aviso?: string }> }) {
  await requireAdminSession();
  const { id } = await params;
  const query = (await searchParams) ?? {};
  const returnTo = safeHistoryReturnPath(query.returnTo, "purchases");
  const historical = await getHistoricalCommercialRecord("purchases", id);
  if (historical.purchase) return <HistoricalPurchase purchase={historical.purchase} returnTo={returnTo} />;
  const purchase = await getPurchaseById(id);
  if (!purchase) notFound();

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    {purchase.status === "draft" ? <Draft purchase={purchase} returnTo={returnTo} saved={query.aviso === "guardado"} /> : <Settled purchase={purchase} returnTo={returnTo} notice={purchase.status === "confirmed" && (query.aviso === "confirmada" || query.aviso === "ya-estaba") ? query.aviso : undefined} />}
  </section></main>;
}
