import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { Facts, RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import { PriceTabs, dangerNote, priceField, successNote } from "@/components/admin/prices/price-parts";
import { requireAdminSession } from "@/lib/admin-session";
import { adminMoney } from "@/lib/admin/money";
import { isUsdRateStale, usdNumber } from "@/lib/admin/usd-rate-age";
import { formatReservationDeadline } from "@/lib/checkout/reservation-deadline";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { saveUsdPricing } from "./actions";

type Params = Record<string, string | string[] | undefined>;
type Row = { id: string; name: string; cost_usd: number | null; markup_percent: number | null; price: number; transfer_price: number | null; cost: number | null };
const pesos = (value: number | null) => value === null ? "-" : adminMoney(Math.round(Number(value)));
const MESSAGES: Record<string, string> = {
  saved: "Guardado: el precio ya se calculó con el último MEP.",
  cleared: "El producto volvió a pesos: su costo en pesos y su % siguen fijando los precios.",
  invalid: "Revisá el costo en USD y el porcentaje (hasta dos decimales). No se cambió nada.",
  rate: "No se pudo leer el MEP en este momento. Probá de nuevo en unos minutos; no se cambió nada.",
  write: "No se pudo guardar. No se cambió nada.",
};
const fieldClass = "grid min-w-0 flex-1 gap-1.5 text-sm font-semibold";

/** Cost and percentage, the two fields both panels send. */
function UsdFields({ row }: { row?: Row }) {
  return <div className="flex flex-wrap items-end gap-3">
    <label className={fieldClass}>Costo en dólares<input name="costUsd" inputMode="decimal" defaultValue={row ? String(row.cost_usd) : undefined} placeholder="2,25" className={priceField} required/></label>
    <label className={fieldClass}>% de ganancia<input name="markup" inputMode="decimal" defaultValue={row ? String(row.markup_percent) : undefined} placeholder="250" className={priceField} required/></label>
  </div>;
}

export default async function UsdPricingPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdminSession();
  const params = await searchParams;
  const notice = [params.done, params.error].find(value => typeof value === "string" && value in MESSAGES) as string | undefined;
  const client = getSupabaseAdminClient();
  const [rate, usd, all] = await Promise.all([
    client.from("usd_rates").select("rate,quoted_at,applied_at").order("id", { ascending: false }).limit(1).maybeSingle(),
    client.from("products").select("id,name,cost_usd,markup_percent,price,transfer_price,cost").not("cost_usd", "is", null).order("name"),
    client.from("products").select("id,name").is("cost_usd", null).eq("historical_identity", false).is("family_id", null).eq("status", "active").order("name").limit(500),
  ]);
  if (rate.error || usd.error || all.error) throw new Error("No se pudieron leer los precios en dólares.");
  const rows = (usd.data ?? []) as Row[];
  const stale = isUsdRateStale(rate.data?.applied_at, new Date());

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={adminUi.screen}>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className={adminUi.title}>Precios</h1>
      <PanelButton panel="usd-add" className={adminUi.secondary}>Pasar un producto a dólares</PanelButton>
    </header>
    <div className="mt-5"><PriceTabs current="usd"/></div>

    <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      {rate.data ? <><strong className="text-[2rem] leading-none font-bold tracking-tight tabular-nums">{pesos(rate.data.rate)}</strong>
        <span className="text-sm text-sf-muted">Dólar MEP vendedor, {formatReservationDeadline(rate.data.applied_at)}. Se actualiza cada 30 minutos.</span></>
        : <span className="text-sf-muted">Todavía no se aplicó ninguna cotización del MEP. Se actualiza cada 30 minutos.</span>}
    </p>
    <div className="mt-4 grid gap-3">
      {stale ? <p role="status" className={adminUi.note}>El dólar no se actualiza desde hace más de una hora: los precios siguen con el último aplicado.</p> : null}
      {notice ? <p role={notice === "saved" || notice === "cleared" ? "status" : "alert"} className={notice === "saved" || notice === "cleared" ? successNote : dangerNote}>{MESSAGES[notice]}</p> : null}
    </div>

    {rows.length ? <ul className={adminUi.list + " mt-4"}>{rows.map(row => <li key={row.id} className={rowItem}>
      <PanelButton panel={`usd-${row.id}`} className={rowClass}>
        <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{row.name}</span>
          <span className="block text-sm text-sf-muted">US$ {usdNumber(row.cost_usd ?? 0)} + {usdNumber(row.markup_percent ?? 0)} %</span></span>
        <RowFigure amount={pesos(row.transfer_price)} detail={`Lista ${pesos(row.price)}`}/>
      </PanelButton>
    </li>)}</ul> : <p className={adminUi.empty + " mt-4"}>Ningún producto tiene precio en dólares todavía.</p>}

    {rows.map(row => <SidePanel key={row.id} id={`usd-${row.id}`} title={row.name}>
      <Facts rows={[
        ["Contado", pesos(row.transfer_price), rate.data ? `US$ ${usdNumber(row.cost_usd ?? 0)} × MEP ${pesos(rate.data.rate)} × (1 + ${usdNumber(row.markup_percent ?? 0)} %)` : "Contado = costo USD × MEP × (1 + %)"],
        ["Lista", pesos(row.price)],
        ["Costo en pesos", pesos(row.cost)],
      ]}/>
      <form action={saveUsdPricing} className="mt-6 grid gap-4">
        <input type="hidden" name="productId" value={row.id}/>
        <UsdFields row={row}/>
        <div className="flex flex-wrap gap-3">
          <button className={adminUi.primary}>Guardar</button>
          <button name="clear" value="1" formNoValidate className={adminUi.secondary}>Volver a pesos</button>
        </div>
        <p className="text-sm text-sf-muted">Se calcula al guardar, con el último dólar aplicado. «Volver a pesos» deja el costo en pesos y el %.</p>
      </form>
    </SidePanel>)}

    <SidePanel id="usd-add" title="Pasar un producto a dólares">
      <form action={saveUsdPricing} className="grid gap-4">
        <label className="grid gap-1.5 text-sm font-semibold">Producto
          <select name="productId" required className={priceField}><option value="">Elegí un producto</option>
            {(all.data ?? []).map(product => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
        <p className="text-sm text-sf-muted">Sólo activos y sin familia.</p>
        <UsdFields/>
        <button className={adminUi.primary + " justify-self-start"}>Pasar a dólares</button>
      </form>
    </SidePanel>
  </section></main>;
}
