import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { requireAdminSession } from "@/lib/admin-session";
import { adminMoney } from "@/lib/admin/money";
import { getHomeCardPricing } from "@/lib/catalog/home-card-presentation";
import { getHomeEligibleProducts, getHomeFeaturedSequence, HOME_FEATURED_LIMIT, type HomeFeaturedProduct } from "@/lib/catalog/home-selection";
import { getCatalogPublications } from "@/services/products";
import { readHomeFeaturedOrder } from "@/services/home-featured-order";
import { moveFeaturedProduct, resetFeaturedOrder } from "./actions";

const small = "inline-flex min-h-10 items-center rounded-full border border-sf-ink/15 bg-sf-surface px-4 text-sm font-semibold disabled:opacity-40";
const special = (product: HomeFeaturedProduct) => getHomeCardPricing(product)?.special ?? 0;

type Search = Promise<{ error?: string; restablecido?: string }>;
export default async function HomeFeaturedOrderPage({ searchParams }: { searchParams: Search }) {
  await requireAdminSession();
  const query = await searchParams;
  let data: { products: HomeFeaturedProduct[]; order: string[]; hidden: number } | null = null;
  try {
    const [catalog, order] = await Promise.all([getCatalogPublications(), readHomeFeaturedOrder()]);
    const products = getHomeFeaturedSequence(catalog, order, special);
    const featured = catalog.filter(product => product.featured);
    data = { products, order, hidden: featured.length - getHomeEligibleProducts(featured).length };
  } catch { data = null; }

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
      <Link href="/admin/configuracion" className="text-sm font-semibold text-sf-olive-strong underline-offset-4 hover:underline">← Datos de la tienda</Link>
      <h1 className="mt-3 text-4xl font-semibold">Destacados de portada</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-sf-ink/65">El orden de «Los más elegidos» en la página de inicio. Se ven los primeros {HOME_FEATURED_LIMIT}. Para sumar o quitar un producto, marcalo o desmarcalo como destacado en <Link href="/admin/productos?featured=true" className="font-semibold text-sf-olive-strong underline">Productos</Link>.</p>
      {query.restablecido ? <p role="status" className="mt-6 rounded-2xl bg-sf-olive-soft p-4 font-semibold text-sf-olive-strong">Listo: la portada vuelve a mostrar primero los más caros.</p> : null}
      {query.error ? <p role="alert" className="mt-6 rounded-2xl border border-sf-danger/30 bg-sf-surface p-4 font-semibold text-sf-danger">No se pudo guardar el orden. Recargá y probá de nuevo.</p> : null}

      {data === null ? <p role="alert" className="mt-8 rounded-2xl border border-amber-300 bg-sf-surface p-5 text-amber-900">No pudimos leer el orden de los destacados. La portada sigue mostrando primero los más caros.</p>
        : <>
          <p className="mt-8 text-sm font-semibold">{data.order.length ? "Orden elegido a mano." : "Todavía no elegiste un orden: se muestran primero los más caros. Al mover uno, el orden queda fijo."}</p>
          {data.hidden > 0 ? <p className="mt-2 text-sm text-sf-ink/65">{data.hidden === 1 ? "1 destacado no se ve porque le falta" : `${data.hidden} destacados no se ven porque les falta`} stock, foto o precio.</p> : null}
          {data.products.length === 0 ? <p className="mt-4 text-sm text-sf-ink/65">No hay destacados que se puedan mostrar. La sección no aparece en la portada.</p> : null}
          <ol className="mt-4 grid gap-3">{data.products.map((product, index) => {
            const onHome = index < HOME_FEATURED_LIMIT;
            return <li key={product.id} className={"grid grid-cols-[64px_1fr] items-center gap-4 rounded-3xl border bg-sf-surface/80 p-3 shadow-sm sm:grid-cols-[64px_1fr_auto] " + (onHome ? "border-sf-olive/30" : "border-sf-ink/10 opacity-80")}>
              {product.primaryImageUrl ? <img src={product.primaryImageUrl} alt="" className="aspect-square w-16 rounded-2xl border border-sf-ink/10 object-cover" /> : <span className="aspect-square w-16 rounded-2xl bg-black/5" />}
              <div className="min-w-0">
                <p className="text-xs text-sf-ink/60">{index + 1}.º · {onHome ? "En portada" : "No entra en la portada"}</p>
                <p className="truncate font-semibold">{product.name}</p>
                <p className="text-sm text-sf-ink/65">{product.homePriceFrom ? "Desde " : ""}{adminMoney(special(product))}</p>
              </div>
              <div className="col-span-2 flex gap-2 sm:col-span-1">
                <form action={moveFeaturedProduct}><input type="hidden" name="id" value={product.id} /><input type="hidden" name="direction" value="up" /><button className={small} disabled={index === 0} aria-label={`Subir «${product.name}»`}>↑ Subir</button></form>
                <form action={moveFeaturedProduct}><input type="hidden" name="id" value={product.id} /><input type="hidden" name="direction" value="down" /><button className={small} disabled={index === data!.products.length - 1} aria-label={`Bajar «${product.name}»`}>↓ Bajar</button></form>
              </div>
            </li>;
          })}</ol>
          {data.order.length ? <form action={resetFeaturedOrder} className="mt-6"><PendingSubmitButton className={small} pendingLabel="Restableciendo…" confirmMessage="¿Volver a mostrar primero los más caros? Se pierde el orden elegido.">Volver al orden por precio</PendingSubmitButton></form> : null}
        </>}
    </section>
  </main>;
}
