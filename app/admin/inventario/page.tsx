import Link from "next/link";

import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { InventoryAvailability } from "@/components/admin/inventory-availability";
import { MovementFinder } from "@/components/admin/inventory/movement-finder";
import { MovementList, type MovementRow } from "@/components/admin/inventory/movement-list";
import { requireAdminSession } from "@/lib/admin-session";
import { saleDetailPath } from "@/lib/admin/history-navigation";
import { movementDayTitle, movementDelta, movementReason, movementsHref } from "@/lib/admin/stock-replenish";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import {
  INVENTORY_MOVEMENT_TYPES,
  listInventoryMovements,
  type InventoryMovement,
  type InventoryMovementType,
} from "@/services/inventory";

type InventorySearchParams = Record<string, string | string[] | undefined>;

const movementLabels: Record<InventoryMovementType, string> = {
  purchase: "Compra",
  sale: "Venta",
  adjustment: "Ajuste",
  return: "Devolución",
  reservation: "Reserva",
  release: "Liberación",
};
const PAGE_SIZE = 50;

const zone = "America/Argentina/Buenos_Aires";
const timeFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const whenFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: zone, dateStyle: "short", timeStyle: "short" });

function getParam(params: InventorySearchParams, key: string) {
  const value = params[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function isMovementType(value: string): value is InventoryMovementType {
  return INVENTORY_MOVEMENT_TYPES.includes(value as InventoryMovementType);
}

/** One row of Movimientos, in plain words: web-checkout reasons are read, never rewritten. */
function movementRow(movement: InventoryMovement): MovementRow {
  const date = new Date(movement.created_at);
  const reason = movementReason(movement.reason);
  const supplier = movement.movement_type === "purchase" ? movement.purchases?.supplier_name_snapshot ?? null : null;
  const order = movement.movement_type === "sale" && movement.order_id ? `Pedido ${movement.orders?.order_number ?? movement.order_id.slice(0, 8)}` : null;
  const channel = movement.orders?.channel;
  return {
    id: movement.id, day: commercialDate(movement.created_at), time: timeFormatter.format(date), when: whenFormatter.format(date),
    type: movementLabels[movement.movement_type], product: movement.products?.name ?? "Producto no disponible",
    reference: supplier ?? order ?? reason, reason, supplier, order,
    delta: movementDelta(movement), balance: `${movement.previous_stock} → ${movement.new_stock}`, quantity: movement.quantity,
    purchaseHref: movement.movement_type === "purchase" && movement.purchase_id ? `/admin/compras/${movement.purchase_id}` : null,
    saleHref: movement.movement_type === "sale" && movement.order_id && channel ? saleDetailPath({ id: movement.order_id, original: { channel, historical_import: channel === "historical" } }) : null,
    stockHref: movement.products ? `/admin/inventario?search=${encodeURIComponent(movement.products.name)}` : null,
  };
}

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams?: Promise<InventorySearchParams>;
}) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const search = getParam(params, "search").trim();
  const product = getParam(params, "product").trim();
  const typeParam = getParam(params, "type").trim();
  const from = getParam(params, "from").trim();
  const to = getParam(params, "to").trim();
  const type = isMovementType(typeParam) ? typeParam : undefined;
  // Reponer and Movimientos are the two tabs; «?view=health» (the former «Qué revisar») now lands in Reponer.
  const movementsView = getParam(params, "view") === "movements" || Boolean(product || type || from || to);
  const shell = adminUi.screen;
  if (!movementsView) return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={shell}><InventoryAvailability search={search} stock={getParam(params, "stock")}/></section></main>;

  const rawPage = Number(getParam(params, "page") || 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 1000000 ? rawPage : 1;
  const result = await listInventoryMovements({
    page,
    search: search || undefined,
    productId: product || undefined,
    type,
    from: from || undefined,
    to: to || undefined,
  });
  const movements = result.data ?? [];
  const totalMovements = result.total ?? movements.length;
  const pages = Math.max(1, Math.ceil(totalMovements / PAGE_SIZE));
  const options = { search, product, type: type ?? "", from, to };
  const today = commercialDate(new Date().toISOString());
  const days: { title: string; rows: MovementRow[] }[] = [];
  for (const movement of movements) {
    const row = movementRow(movement), title = movementDayTitle(row.day, today);
    if (days.at(-1)?.title === title) days.at(-1)!.rows.push(row); else days.push({ title, rows: [row] });
  }
  const productName = product ? movements[0]?.products?.name ?? "Un producto" : "";

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className={shell}>
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className={adminUi.title + " mr-auto"}>Movimientos</h1>
          <Link href="/admin/compras/nueva" className={adminUi.secondary}>Cargar una compra</Link>
        </header>
        <MovementFinder options={options} productName={productName} types={INVENTORY_MOVEMENT_TYPES.map(value => [value, movementLabels[value]])}>
          {result.error ? (
            <p role="alert" className="rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger">{result.error}</p>
          ) : movements.length === 0 ? (
            <div className={adminUi.empty}><p className="font-semibold text-sf-heading">No hay movimientos</p><p className="mt-1">Probá con otra búsqueda o sacá los filtros.</p></div>
          ) : (
            <MovementList days={days} />
          )}
          {!result.error && movements.length ? <nav aria-label="Paginación de movimientos" className="mt-6 flex flex-wrap items-center justify-between gap-4 text-[.9375rem]">
            <p className="text-sf-muted">{totalMovements} movimiento{totalMovements === 1 ? "" : "s"} · Página {page} de {pages}{page >= pages ? <span className="block">Los cambios anteriores no quedaron registrados.</span> : null}</p>
            <div className="flex gap-2">{page > 1 ? <Link className={adminUi.secondary} href={movementsHref(options, page - 1)}>Anterior</Link> : null}{page * PAGE_SIZE < (result.total ?? 0) ? <Link className={adminUi.secondary} href={movementsHref(options, page + 1)}>Siguiente</Link> : null}</div>
          </nav> : null}
        </MovementFinder>
      </section>
    </main>
  );
}
