import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { AutomaticCashLine, PriceMoveLine, roundingLabel } from "@/components/admin/price-move";
import { MoveFigure, PriceTabs, SkipList, dangerNote, priceField, successNote } from "@/components/admin/prices/price-parts";
import { requireAdminSession } from "@/lib/admin-session";
import { BULK_PRICE_LIMIT, parsePercent, type BulkPricePlan } from "@/lib/admin/bulk-price";
import { countLabel } from "@/lib/admin/price-groups";
import { PRODUCT_STATUSES } from "@/lib/products/admin-product-policy";
import { productStatusLabel } from "@/lib/products/product-availability";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getAdminCategories, getAdminProducts } from "@/services/admin";
import { planPriceFromRows, priceFingerprint, readPriceRows } from "@/services/bulk-price";
import { applyBulkPrice } from "./actions";

type Params = Record<string, string | string[] | undefined>;
const one = (params: Params, key: string) => { const value = params[key]; return typeof value === "string" ? value.trim() : ""; };
const ERRORS: Record<string, string> = {
  invalid: "La selección o el porcentaje no son válidos. No se cambió ningún precio.",
  read: "No pudimos leer los productos. No se cambió ningún precio.",
  changed: "Algún precio cambió desde la vista previa. No se cambió ningún precio: revisá la lista de nuevo.",
  write: "No se pudo guardar el ajuste. No se cambió ningún precio.",
};

export default async function BulkPricePage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdminSession();
  const params = await searchParams;
  const search = one(params, "search"), category = one(params, "category");
  const status = (PRODUCT_STATUSES as readonly string[]).includes(one(params, "status")) ? one(params, "status") : "";
  const percentText = one(params, "percent"), bp = parsePercent(percentText);
  const categories = await getAdminCategories();
  const query = new URLSearchParams({ search, category, status, percent: percentText }).toString();

  let plan: BulkPricePlan | null = null, readError: string | null = null;
  if (bp !== null) {
    const products = await getAdminProducts({ search, category, status: status || undefined, requireComplete: true });
    if (products.error) readError = products.error;
    else {
      try {
        const client = getSupabaseAdminClient();
        plan = await planPriceFromRows(client, await readPriceRows(client, (products.data ?? []).filter(p => !p.component_offer).map(p => p.id)), bp);
      } catch { readError = "No pudimos leer los precios actuales."; }
    }
  }
  const done = one(params, "done"), error = ERRORS[one(params, "error")];
  const total = plan?.roundingCents ?? 0;

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <h1 className={adminUi.title}>Precios</h1>
      <div className="mt-5"><PriceTabs current="percent" aside={<Link href="/admin/productos/familias/precios" className={adminUi.link}>Precios de familias</Link>} /></div>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="grid w-32 gap-1.5 text-sm font-semibold">Porcentaje<span className="flex items-center gap-2"><input name="percent" defaultValue={percentText} required inputMode="decimal" pattern="-?\d{1,3}([.,]\d{1,2})?" placeholder="10 o -5" className={priceField + " w-full font-semibold"} /><span aria-hidden="true">%</span></span></label>
        <label className="grid min-w-40 flex-1 gap-1.5 text-sm font-semibold">Categoría<select name="category" defaultValue={category} className={priceField}>
          <option value="">Todo el catálogo</option>{(categories.data ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="grid min-w-40 flex-1 gap-1.5 text-sm font-semibold">Estado<select name="status" defaultValue={status} className={priceField}>
          <option value="">Cualquiera</option>{PRODUCT_STATUSES.map(s => <option key={s} value={s}>{productStatusLabel(s)}</option>)}</select></label>
        <label className="grid min-w-48 flex-[2] gap-1.5 text-sm font-semibold">Que digan<input name="search" defaultValue={search} maxLength={80} placeholder="Nombre o código" className={priceField} /></label>
        <button type="submit" className={adminUi.secondary}>Ver cómo queda</button>
      </form>
      <div className="mt-4 grid gap-3">
        {done && Number.isInteger(Number(done)) ? <p role="status" className={successNote}>{`Se ${done === "1" ? "ajustó 1 producto" : `ajustaron ${done} productos`}.`}</p> : null}
        {error ? <p role="alert" className={dangerNote}>{error}</p> : null}
        {percentText && bp === null ? <p role="alert" className={dangerNote}>Ingresá un porcentaje entre -50 y 100, distinto de 0, con hasta dos decimales.</p> : null}
        {readError ? <p role="alert" className={dangerNote}>{readError}</p> : null}
      </div>

      {plan && bp !== null ? <div className="mt-2 grid gap-5">
        <SkipList items={plan.skip} one="producto" many="productos" name={skip => skip.row.name} />
        {plan.tooMany ? <p role="alert" className={dangerNote}>{`Son más de ${BULK_PRICE_LIMIT}. Acotá la búsqueda o la categoría; no se ajusta una parte sola.`}</p>
          : plan.change.length ? <form action={applyBulkPrice} className="grid gap-4">
            <input type="hidden" name="percent" value={percentText} /><input type="hidden" name="returnQuery" value={query} />
            <div className={adminUi.list}>
              <div className="flex items-center gap-3 border-b border-sf-border px-3.5 py-2.5 text-sm text-sf-muted sm:px-4">
                <span className="min-w-0 flex-1">{countLabel(plan.change.length, "producto", "productos")} · {percentText} %</span>
                <span className="w-24 text-right sm:w-28">Lista</span><span className="w-24 text-right sm:w-28">Contado</span>
              </div>
              <ul>{plan.change.map(({ row, list, special }) => <li key={row.id} className="border-b border-sf-border last:border-b-0">
                <label className="flex min-h-14 items-center gap-3 px-3.5 pt-3 sm:px-4">
                  <input type="checkbox" name="productId" value={row.id} defaultChecked className="size-5 shrink-0 accent-sf-olive" />
                  <input type="hidden" name={`seen-${row.id}`} value={priceFingerprint(row)} />
                  <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{row.name}</span>
                  <span className="w-24 sm:w-28"><MoveFigure move={list} /></span>
                  <span className="w-24 sm:w-28"><MoveFigure move={special} /></span>
                </label>
                <details className="pr-3.5 pb-3 pl-11 text-sm sm:pr-4 sm:pl-12">
                  <summary className="inline-flex min-h-8 cursor-pointer items-center text-sf-muted select-none focus-visible:outline-2 focus-visible:outline-sf-olive">Ver cuenta</summary>
                  <span className="block text-sf-muted">{row.sku || "Sin SKU"}</span>
                  <PriceMoveLine label="Lista" move={list} />
                  {special.approved ? <PriceMoveLine label="Especial aprobado" move={special} /> : <AutomaticCashLine fromCents={special.fromCents} toCents={special.toCents} />}
                </details>
              </li>)}</ul>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sf-muted">Lista y contado aprobado, redondeados a $ 100. Redondeo sumando una unidad de cada producto: <strong className="text-sf-heading">{roundingLabel(total)}</strong>.</p>
              <button type="submit" className={adminUi.primary}>Confirmar ajuste de precios</button>
            </div>
          </form> : <p className={adminUi.empty}>Ningún producto de esta búsqueda se puede ajustar.</p>}
      </div> : null}
    </section>
  </main>;
}
