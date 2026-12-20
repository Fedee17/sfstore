import Link from "next/link";

import { StockHealthDashboard } from "@/components/admin/sales/stock-health";
import { getStockHealth } from "@/services/commercial-history";
import { AdminNav } from "@/components/admin/admin-nav";
import { InventoryAvailability } from "@/components/admin/inventory-availability";
import {
  GetNavigationForm,
  GetNavigationSubmitButton,
} from "@/components/admin/get-navigation-form";
import { requireAdminSession } from "@/lib/admin-session";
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

const dateFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  dateStyle: "short",
  timeStyle: "short",
});

function getParam(params: InventorySearchParams, key: string) {
  const value = params[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function isMovementType(value: string): value is InventoryMovementType {
  return INVENTORY_MOVEMENT_TYPES.includes(value as InventoryMovementType);
}

function MovementReference({ movement }: { movement: InventoryMovement }) {
  if (movement.movement_type === "purchase" && movement.purchase_id) {
    return (
      <Link
        href={`/admin/compras/${movement.purchase_id}`}
        className="font-semibold text-sf-olive underline-offset-4 hover:underline"
      >
        {movement.purchases?.supplier_name_snapshot ?? "Ver compra"}
      </Link>
    );
  }

  if (movement.movement_type === "sale" && movement.order_id) {
    return (
      <span>
        Pedido {movement.orders?.order_number ?? movement.order_id.slice(0, 8)}
      </span>
    );
  }

  return <span>-</span>;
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
  const view = getParam(params, "view") === "movements" || Boolean(product || type || from || to) ? "movements" : getParam(params, "view") === "health" ? "health" : "availability";
  const shell = "mx-auto max-w-6xl px-4 py-8 sm:px-8";
  const field = "grid gap-2 text-sm font-semibold";
  const input = "h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal";
  const pager = "inline-flex min-h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-4 font-semibold text-sf-olive hover:border-sf-olive/40";
  const header = (subtitle: string) => <><h1 className="text-3xl font-semibold tracking-tight">Inventario</h1><p className="mt-1 text-sm text-sf-muted">{subtitle}</p>
    <nav aria-label="Inventario" className="mt-5 flex flex-wrap gap-2">{[["availability","Disponibilidad y reposición"],["health","Qué revisar"],["movements","Movimientos"]].map(([key,label])=><Link key={key} href={key==="availability"?"/admin/inventario":`/admin/inventario?view=${key}`} aria-current={view===key?"page":undefined} className={`inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold transition ${view===key?"border-sf-olive bg-sf-olive text-sf-surface":"border-sf-border bg-sf-surface text-sf-olive hover:border-sf-olive/40"}`}>{label}</Link>)}</nav></>;
  if (view === "health") return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={shell}>{header("Lo que se puede agotar y lo que lleva tiempo sin venderse.")}<StockHealthDashboard health={await getStockHealth().catch(()=>null)}/></section></main>;
  if (view === "availability") return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={shell}>{header("De menor a mayor stock, con los días que alcanza al ritmo actual.")}<InventoryAvailability search={search} stock={getParam(params,"stock")}/></section></main>;
  const rawPage=Number(getParam(params,"page")||1);
  const page=Number.isSafeInteger(rawPage)&&rawPage>0&&rawPage<=1000000?rawPage:1;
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
  const hasFilters = Boolean(search || product || type || from || to);
  function pageHref(next:number){const query=new URLSearchParams({view:"movements",page:String(next)});for(const [key,value] of Object.entries({search,product,type,from,to}))if(value)query.set(key,value);return `/admin/inventario?${query}`;}

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className={shell}>
        {header("Solo los movimientos registrados; no reconstruye cambios anteriores.")}

        <GetNavigationForm className="mt-5 grid gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:grid-cols-2 sm:items-end lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
          <input type="hidden" name="view" value="movements" />
          {product ? <input type="hidden" name="product" value={product} /> : null}
          <label className={field + " sm:col-span-2 lg:col-span-1"}>
            Buscar producto
            <input name="search" defaultValue={search} placeholder="Nombre, slug o SKU" className={input} />
          </label>
          <label className={field}>
            Tipo
            <select name="type" defaultValue={type ?? ""} className={input}>
              <option value="">Todos</option>
              {INVENTORY_MOVEMENT_TYPES.map((movementType) => (
                <option key={movementType} value={movementType}>
                  {movementLabels[movementType]}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            Desde
            <input name="from" type="date" defaultValue={from} className={input} />
          </label>
          <label className={field}>
            Hasta
            <input name="to" type="date" defaultValue={to} className={input} />
          </label>
          <div className="flex gap-2">
            <GetNavigationSubmitButton
              pendingLabel="Filtrando..."
              className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
            >
              Filtrar
            </GetNavigationSubmitButton>
            {hasFilters ? (
              <Link href="/admin/inventario?view=movements" className="inline-flex h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40">
                Limpiar
              </Link>
            ) : null}
          </div>
        </GetNavigationForm>

        {result.error ? (
          <p role="alert" className="mt-5 rounded-2xl bg-sf-danger-soft p-4 text-sm font-semibold text-sf-danger">
            {result.error}
          </p>
        ) : movements.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">
            No hay movimientos para este filtro.
          </p>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">
            {movements.map((movement) => (
              <li
                key={movement.id}
                className="grid gap-x-4 gap-y-2 border-t border-sf-border/70 px-4 py-3.5 first:border-t-0 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)_minmax(0,0.5fr)_minmax(0,0.6fr)_minmax(0,1.3fr)] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="break-words font-semibold">
                    {movement.products?.name ?? "Producto no disponible"}
                  </p>
                  <p className="mt-0.5 text-xs text-sf-muted">
                    {dateFormatter.format(new Date(movement.created_at))}
                  </p>
                </div>
                <p className="text-sm font-semibold text-sf-olive"><span className="sr-only">Tipo: </span>{movementLabels[movement.movement_type]}</p>
                <p className="text-sm"><span className="text-sf-muted">Cant. </span><span className="font-semibold">{movement.quantity}</span></p>
                <p className="text-sm"><span className="text-sf-muted">Saldo </span><span className="font-semibold">{movement.previous_stock} → {movement.new_stock}</span></p>
                <div className="min-w-0 text-sm">
                  <p className="break-words">{movement.reason || "Sin motivo"}</p>
                  <p className="mt-0.5 break-words text-xs text-sf-muted">
                    <MovementReference movement={movement} />
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {!result.error ? <nav aria-label="Paginación de movimientos" className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm"><p className="text-sf-muted">{totalMovements} movimiento{totalMovements === 1 ? "" : "s"} · Página {page}</p><div className="flex gap-2">{page>1?<Link className={pager} href={pageHref(page-1)}>Anterior</Link>:null}{page*50<(result.total??0)?<Link className={pager} href={pageHref(page+1)}>Siguiente</Link>:null}</div></nav>:null}
      </section>
    </main>
  );
}
