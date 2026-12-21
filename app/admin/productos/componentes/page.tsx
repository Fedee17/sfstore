import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { ComponentRecipeForm } from "@/components/admin/component-recipe-form";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import { requireAdminSession } from "@/lib/admin-session";
import { adminMoney } from "@/lib/admin/money";
import { chargerGrid } from "@/lib/products/charger-grid";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { listComponentRecipes } from "@/services/component-inventory";


export default async function ComponentsPage() {
  await requireAdminSession();
  const recipes = await listComponentRecipes();
  const { data, error } = await getSupabaseAdminClient().from("products").select("id,name,sku,stock").eq("historical_identity", false).order("id").limit(501);
  if (error || (data?.length ?? 0) > 500) throw new Error("No se pudo cargar el selector completo. Se requiere una búsqueda paginada si hay más de 500 SKU.");
  const products = data ?? [];
  const grid = chargerGrid(recipes, products);
  const offers = new Map(recipes.map(r => [r.id, r.offers]));
  const blocked = grid.missing.map(cable => ({ cable, combos: grid.rows.filter(row => row.cells.some(cell => cell.cable.id === cable.id)).length }));

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={adminUi.screen}>
    <h1 className={adminUi.title}>Cargadores</h1>
    {grid.total !== null ? <p className="mt-6 flex items-baseline gap-2"><strong className="text-[2rem] leading-none font-bold tabular-nums">{grid.total}</strong><span>cargadores se pueden armar hoy</span></p> : null}
    {blocked.length ? <div className="mt-4 grid gap-2">{blocked.map(({ cable, combos }) => <p key={cable.id} role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sf-danger-soft px-4 py-2 font-medium text-sf-danger">
      <span>Sin {cable.name}: {combos} {combos === 1 ? "combo no aparece" : "combos no aparecen"} en la web</span>
      <Link href="/admin/compras/nueva" className="inline-flex min-h-11 items-center underline underline-offset-4">Cargar compra</Link>
    </p>)}</div> : null}

    {grid.rows.length ? <div className="mt-5 overflow-x-auto">
      <table className="w-full min-w-[34rem] border-collapse text-left">
        <caption className="sr-only">Combos por cabezal y cable</caption>
        <thead><tr className="border-b border-sf-border">
          <th scope="col" className="w-1/3 py-3 pr-3"><span className="sr-only">Cabezal</span></th>
          {grid.rows[0].cells.map(cell => <th key={cell.connector} scope="col" className="border-l border-sf-border px-4 py-3 align-top font-semibold">
            {cell.connector === "cc" ? "Cable USB-C a USB-C" : "Cable USB-C a Lightning"}
            {grid.cables.length === 2 ? <span className={"block text-sm " + (cell.cable.stock ? "font-normal text-sf-muted" : "font-semibold text-sf-danger")}>{cell.cable.stock ? `hay ${cell.cable.stock}` : "Sin stock"}</span> : null}
          </th>)}
        </tr></thead>
        <tbody>{grid.rows.map(row => <tr key={row.recipeId} className="border-b border-sf-border">
          <th scope="row" className="py-4 pr-3 align-middle font-semibold">{row.head.name}<span className={"block text-sm " + (row.head.stock ? "font-normal text-sf-muted" : "font-semibold text-sf-danger")}>{row.head.stock ? `hay ${row.head.stock}` : "Sin stock"}</span></th>
          {row.cells.map(cell => {
            const offer = offers.get(row.recipeId)?.[cell.connector];
                        return <td key={cell.connector} className="border-l border-sf-border p-0 align-top">
              <PanelButton panel={`combo-${row.recipeId}-${cell.connector}`} className="block w-full px-4 py-3 text-left transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive">
                <span className="block text-[1.75rem] leading-tight font-bold tabular-nums">{cell.combos}</span>
                {cell.limit ? <span className={"block text-sm " + (cell.combos ? "text-sf-muted" : "font-semibold text-sf-danger")}>{cell.limit}</span> : null}
                <span className="block text-sm text-sf-muted">{offer ? adminMoney(offer.transferPrice) : "Sin precio"}</span>
              </PanelButton>
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div> : <p className={adminUi.empty + " mt-6"}>Todavía no hay combos.</p>}

    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-sf-muted">{grid.rows.length ? "Comparten piezas: al vender uno bajan los demás." : null}</p>
      <PanelButton panel="charger-new" className={adminUi.secondary}>Sumar otro cabezal</PanelButton>
    </div>

    {grid.rows.flatMap(row => row.cells.map(cell => {
      const offer = offers.get(row.recipeId)?.[cell.connector];
      return <SidePanel key={`${row.recipeId}-${cell.connector}`} id={`combo-${row.recipeId}-${cell.connector}`} title={offer?.name ?? `${row.head.name} + ${cell.cable.name}`}>
        <dl>{([
          ["Combos posibles", String(cell.combos)],
          ["Combo, contado", offer ? adminMoney(offer.transferPrice) : "Sin precio: falta el precio de una pieza"],
          ["Combo, lista", offer ? adminMoney(offer.listPrice) : "Sin precio"],
          [row.head.name, `hay ${row.head.stock}`],
          [cell.cable.name, `hay ${cell.cable.stock}`],
        ] as const).map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-b border-sf-border/70 py-2.5"><dt className="text-sf-muted">{label}</dt><dd className="text-right">{value}</dd></div>)}</dl>
        <p className="mt-4 text-sm text-sf-muted">El combo no tiene stock propio: sale de sus piezas. Si llegan cargadores completos, en la compra decís cuántos traen cada cable.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {[row.head, cell.cable].map(piece => <Link key={piece.id} href={`/admin/productos/${piece.id}/editar`} className={adminUi.secondary}>Abrir {piece.name}</Link>)}
          {[row.head, cell.cable].map(piece => <Link key={`m-${piece.id}`} href={`/admin/inventario?view=movements&product=${encodeURIComponent(piece.id)}`} className={adminUi.link}>Movimientos de {piece.name}</Link>)}
          {cell.combos === 0 ? <Link href="/admin/compras/nueva" className={adminUi.link}>Cargar compra</Link> : null}
        </div>
      </SidePanel>;
    }))}

    <SidePanel id="charger-new" title="Sumar otro cabezal">
      <ComponentRecipeForm products={products} defaults={{ cc: recipes[0]?.cable_cc_product, lightning: recipes[0]?.cable_lightning_product }}/>
    </SidePanel>
  </section></main>;
}
