import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { listComponentRecipes } from "@/services/component-inventory";
import { ComponentRecipeForm } from "@/components/admin/component-recipe-form";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function ComponentsPage() {
  await requireAdminSession();
  const recipes = await listComponentRecipes();
  const { data, error } = await getSupabaseAdminClient().from("products").select("id,name,sku,stock").eq("historical_identity", false).order("id").limit(501);
  if (error || (data?.length ?? 0) > 500) throw new Error("No se pudo cargar el selector completo. Se requiere una búsqueda paginada si hay más de 500 SKU.");
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className="mx-auto max-w-5xl px-5 py-8">
    <Link href="/admin/productos" className="font-semibold underline">Volver a productos</Link>
    <h1 className="mt-4 text-3xl font-semibold">Cargadores por componentes</h1>
    <p className="mt-3">El conjunto no tiene inventario independiente: cada venta utiliza un cabezal y el cable elegido. La conversión de compras confirmadas requiere su procedimiento revisado, no se ejecuta desde esta pantalla.</p>
    {recipes.map(r => <div className="mt-4 rounded-xl border p-4" key={r.id}><p className="font-semibold">{r.name}</p>
      {Object.values(r.offers).length ? Object.values(r.offers).map(o => <p key={o.version}>{o.name} · contado ${o.transferPrice.toLocaleString("es-AR")} · lista ${o.listPrice.toLocaleString("es-AR")}</p>)
        : <p>Sin precio: falta el precio de una pieza.</p>}</div>)}
    <ComponentRecipeForm products={data ?? []}/>
  </section></main>;
}
