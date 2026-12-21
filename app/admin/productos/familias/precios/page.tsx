import Link from "next/link";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { AutomaticCashLine, PriceMoveLine, roundingLabel } from "@/components/admin/price-move";
import { MoveFigure, SkipList, dangerNote, priceField, successNote } from "@/components/admin/prices/price-parts";
import { requireAdminSession } from "@/lib/admin-session";
import { parsePercent } from "@/lib/admin/bulk-price";
import { BULK_FAMILY_LIMIT, familyFingerprint, planBulkFamilyPrice, type FamilyPricePlan } from "@/lib/admin/bulk-family-price";
import { adminMoneyFromCents } from "@/lib/admin/money";
import { countLabel } from "@/lib/admin/price-groups";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getAdminCategories } from "@/services/admin";
import { readFamilyPriceRows } from "@/services/bulk-family-price";
import { applyBulkFamilyPrice } from "./actions";

type Params = Record<string, string | string[] | undefined>;
const one = (params: Params, key: string) => { const value = params[key]; return typeof value === "string" ? value.trim() : ""; };
const ERRORS: Record<string, string> = {
  invalid: "La selección o el porcentaje no son válidos. No se cambió ningún precio.",
  read: "No pudimos leer las familias. No se cambió ningún precio.",
  changed: "Alguna familia o variante cambió desde la vista previa. No se cambió ningún precio: revisá la lista de nuevo.",
  write: "No se pudo guardar el ajuste. No se cambió ningún precio.",
};

export default async function BulkFamilyPricePage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdminSession();
  const params = await searchParams;
  const search = one(params, "search").slice(0, 80), category = one(params, "category");
  const percentText = one(params, "percent"), bp = parsePercent(percentText);
  const categories = await getAdminCategories();
  const query = new URLSearchParams({ search, category, percent: percentText }).toString();

  let plan: FamilyPricePlan | null = null, readError: string | null = null;
  if (bp !== null) {
    try { plan = planBulkFamilyPrice(await readFamilyPriceRows(getSupabaseAdminClient(), { search, category }), bp); }
    catch (cause) { readError = cause instanceof Error && cause.message === "BULK_FAMILY_TOO_BROAD" ? "Son demasiadas familias. Acotá la búsqueda o la categoría." : "No pudimos leer las familias."; }
  }
  const done = one(params, "done"), error = ERRORS[one(params, "error")];

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <Link href="/admin/productos/familias" className={adminUi.link + " -ml-1 gap-1 no-underline"}><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a familias</Link>
      <h1 className={adminUi.title + " mt-1"}>Precios de familias</h1>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="grid w-32 gap-1.5 text-sm font-semibold">Porcentaje<span className="flex items-center gap-2"><input name="percent" defaultValue={percentText} required inputMode="decimal" pattern="-?\d{1,3}([.,]\d{1,2})?" placeholder="10 o -5" className={priceField + " w-full font-semibold"} /><span aria-hidden="true">%</span></span></label>
        <label className="grid min-w-40 flex-1 gap-1.5 text-sm font-semibold">Categoría<select name="category" defaultValue={category} className={priceField}>
          <option value="">Todas</option>{(categories.data ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="grid min-w-48 flex-[2] gap-1.5 text-sm font-semibold">Buscar familia<input name="search" defaultValue={search} maxLength={80} placeholder="Nombre de la familia" className={priceField} /></label>
        <button type="submit" className={adminUi.secondary}>Ver cómo queda</button>
      </form>
      <div className="mt-4 grid gap-3">
        {done && Number.isInteger(Number(done)) ? <p role="status" className={successNote}>{`Se ${done === "1" ? "ajustó 1 familia" : `ajustaron ${done} familias`}.`}</p> : null}
        {error ? <p role="alert" className={dangerNote}>{error}</p> : null}
        {percentText && bp === null ? <p role="alert" className={dangerNote}>Ingresá un porcentaje entre -50 y 100, distinto de 0, con hasta dos decimales.</p> : null}
        {readError ? <p role="alert" className={dangerNote}>{readError}</p> : null}
      </div>

      {plan && bp !== null ? <div className="mt-2 grid gap-5">
        <SkipList items={plan.skip} one="familia" many="familias" name={skip => skip.family.name} />
        {plan.tooMany ? <p role="alert" className={dangerNote}>{`Son más de ${BULK_FAMILY_LIMIT} familias. Acotá la búsqueda o la categoría; no se ajusta una parte sola.`}</p>
          : plan.change.length ? <form action={applyBulkFamilyPrice} className="grid gap-4">
            <input type="hidden" name="percent" value={percentText} /><input type="hidden" name="returnQuery" value={query} />
            <div className={adminUi.list}>
              <p className="border-b border-sf-border px-3.5 py-2.5 text-sm text-sf-muted sm:px-4">{countLabel(plan.change.length, "familia", "familias")} · {percentText} %</p>
              <ul>{plan.change.map(({ family, base, variants }) => {
                const inheriting = variants.filter(v => v.inherits).length;
                const own = variants.filter(v => !v.inherits);
                return <li key={family.id} className="border-b border-sf-border last:border-b-0">
                  <label className="flex min-h-14 items-center gap-3 px-3.5 pt-3 sm:px-4">
                    <input type="checkbox" name="familyId" value={family.id} defaultChecked className="size-5 shrink-0 accent-sf-olive" />
                    <input type="hidden" name={`seen-${family.id}`} value={familyFingerprint(family)} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold wrap-anywhere">{family.name}</span>
                      <span className="block text-sm text-sf-muted">{`${inheriting} ${inheriting === 1 ? "sigue" : "siguen"} este precio`}{own.map(v => `, ${v.variant.name} ${adminMoneyFromCents(v.list.toCents)}`).join("")}</span>
                    </span>
                    <span className="w-28 shrink-0"><MoveFigure move={base} /></span>
                  </label>
                  <details className="pr-3.5 pb-3 pl-11 text-sm sm:pr-4 sm:pl-12">
                    <summary className="inline-flex min-h-8 cursor-pointer items-center text-sf-muted select-none focus-visible:outline-2 focus-visible:outline-sf-olive">Ver contado y redondeo</summary>
                    <PriceMoveLine label="Precio base" move={base} />
                    {variants.filter(v => !v.inherits || v.special.approved).map(({ variant, inherits, list, special }) => <span key={variant.id} className="mt-1 block border-l-2 border-sf-border pl-2">
                      <span className="font-semibold">{variant.sku || variant.name}</span>
                      {inherits ? null : <PriceMoveLine label="Precio propio" move={list} />}
                      {special.approved ? <PriceMoveLine label="Especial aprobado" move={special} /> : <AutomaticCashLine fromCents={special.fromCents} toCents={special.toCents} />}
                    </span>)}
                  </details>
                </li>;
              })}</ul>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sf-muted">Precio base, precios propios y contado aprobado, redondeados a $ 100. Redondeo sumando el precio base y una unidad de cada precio propio: <strong className="text-sf-heading">{roundingLabel(plan.roundingCents)}</strong>.</p>
              <button type="submit" className={adminUi.primary}>Confirmar ajuste de precios</button>
            </div>
          </form> : <p className={adminUi.empty}>Ninguna familia de esta búsqueda se puede ajustar.</p>}
      </div> : null}
      <p className="mt-8"><Link href="/admin/productos/precios" className={adminUi.link}>Ajustar productos sueltos</Link></p>
    </section>
  </main>;
}
