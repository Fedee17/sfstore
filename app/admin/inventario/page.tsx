import Link from "next/link";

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
  const view = getParam(params, "view") === "movements" || Boolean(product || type || from || to) ? "movements" : "availability";
  const tabs = <nav aria-label="Inventario" className="mt-6 flex flex-wrap gap-3">{[["availability","Disponibilidad y reposición"],["movements","Movimientos"]].map(([key,label])=><Link key={key} href={key==="movements"?"/admin/inventario?view=movements":"/admin/inventario"} aria-current={view===key?"page":undefined} className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${view===key?"bg-sf-olive text-white":"bg-sf-surface"}`}>{label}</Link>)}</nav>;
  if (view === "availability") return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className="mx-auto max-w-7xl px-5 py-10 sm:px-8"><h1 className="text-3xl font-semibold sm:text-4xl">Inventario</h1>{tabs}<InventoryAvailability search={search} stock={getParam(params,"stock")}/></section></main>;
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
      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-sf-brown">
          Admin
        </p>
        <h1 className="mt-3 text-4xl font-semibold">Inventario</h1>
        {tabs}
        <p className="mt-2 max-w-3xl text-sm leading-6 text-sf-heading/60">
          El stock del producto es el saldo operativo actual. Este historial refleja
          los movimientos realmente registrados; no reconstruye cambios anteriores.
        </p>

        <GetNavigationForm className="mt-8 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm">
          <input type="hidden" name="view" value="movements" />
          {product ? <input type="hidden" name="product" value={product} /> : null}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5 xl:items-end">
            <label className="grid gap-2 xl:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Buscar producto
              </span>
              <input
                name="search"
                defaultValue={search}
                placeholder="Nombre, slug o SKU"
                className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Tipo
              </span>
              <select
                name="type"
                defaultValue={type ?? ""}
                className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              >
                <option value="">Todos</option>
                {INVENTORY_MOVEMENT_TYPES.map((movementType) => (
                  <option key={movementType} value={movementType}>
                    {movementLabels[movementType]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Desde
              </span>
              <input
                name="from"
                type="date"
                defaultValue={from}
                className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">
                Hasta
              </span>
              <input
                name="to"
                type="date"
                defaultValue={to}
                className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 text-sm outline-none transition focus:border-sf-olive"
              />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <GetNavigationSubmitButton
              pendingLabel="Filtrando..."
              className="h-12 rounded-2xl bg-sf-olive px-6 text-sm font-semibold text-white transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
            >
              Aplicar filtros
            </GetNavigationSubmitButton>
            {hasFilters ? (
              <Link
                href="/admin/inventario?view=movements"
                className="flex h-12 items-center rounded-2xl border border-sf-brown/30 px-6 text-sm font-semibold text-sf-brown transition hover:border-sf-brown"
              >
                Limpiar
              </Link>
            ) : null}
          </div>
        </GetNavigationForm>

        {result.error ? (
          <p role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
            {result.error}
          </p>
        ) : null}

        {!result.error ? <div className="mt-6 flex flex-wrap gap-3 text-sm text-sf-heading/60">
          <span className="rounded-full border border-sf-brown/15 bg-sf-surface/60 px-4 py-2">
            {totalMovements} movimiento{totalMovements === 1 ? "" : "s"}
          </span>
          <span className="rounded-full border border-sf-brown/15 bg-sf-surface/60 px-4 py-2">
            Página {page} · hasta 50 movimientos por página
          </span>
        </div> : null}

        {!result.error && movements.length === 0 ? (
          <div className="mt-8 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-8 text-center shadow-sm">
            <h2 className="text-2xl font-semibold">Sin movimientos</h2>
            <p className="mt-3 text-sm text-sf-heading/60">
              No hay movimientos registrados con estos filtros.
            </p>
          </div>
        ) : result.error ? null : (
          <div className="mt-8 grid gap-3">
            {movements.map((movement) => (
              <article
                key={movement.id}
                className="grid gap-4 rounded-3xl border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm lg:grid-cols-[1.15fr_0.55fr_0.55fr_0.8fr_1.2fr] lg:items-center"
              >
                <div className="min-w-0">
                  <p className="break-words font-semibold">
                    {movement.products?.name ?? "Producto no disponible"}
                  </p>
                  <p className="mt-1 text-xs text-sf-heading/50">
                    {dateFormatter.format(new Date(movement.created_at))}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.08em] text-sf-heading/45">Tipo</p>
                  <p className="mt-1 font-semibold text-sf-brown">
                    {movementLabels[movement.movement_type]}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.08em] text-sf-heading/45">Cantidad</p>
                  <p className="mt-1 font-semibold">{movement.quantity}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.08em] text-sf-heading/45">Saldo</p>
                  <p className="mt-1 font-semibold">
                    {movement.previous_stock} → {movement.new_stock}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-[0.08em] text-sf-heading/45">Motivo / referencia</p>
                  <p className="mt-1 break-words text-sm">
                    {movement.reason || "Sin motivo"}
                  </p>
                  <p className="mt-1 break-words text-xs text-sf-heading/55">
                    <MovementReference movement={movement} />
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
        {!result.error ? <nav aria-label="Paginación de movimientos" className="mt-6 flex flex-wrap gap-4 text-sm font-semibold">{page>1?<Link className="inline-flex min-h-11 items-center underline" href={pageHref(page-1)}>Anterior</Link>:null}{page*50<(result.total??0)?<Link className="inline-flex min-h-11 items-center underline" href={pageHref(page+1)}>Siguiente</Link>:null}</nav>:null}
      </section>
    </main>
  );
}
