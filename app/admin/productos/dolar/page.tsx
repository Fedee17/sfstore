import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { formatReservationDeadline } from "@/lib/checkout/reservation-deadline";
import { saveUsdPricing } from "./actions";

type Params = Record<string, string | string[] | undefined>;
type Row = { id: string; name: string; cost_usd: number | null; markup_percent: number | null; price: number; transfer_price: number | null; cost: number | null };
const pesos = (value: number | null) => value === null ? "-" : `$ ${Number(value).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
const field = "h-11 w-28 rounded-xl border border-sf-border bg-sf-canvas px-3";
const button = "h-11 rounded-xl border border-sf-border px-4 font-semibold";
const MESSAGES: Record<string, string> = {
  saved: "Guardado: el precio ya se calculó con el último MEP.",
  cleared: "El producto volvió a precio manual en pesos, con sus últimos precios.",
  invalid: "Revisá el costo en USD y el porcentaje (hasta dos decimales). No se cambió nada.",
  rate: "No se pudo leer el MEP en este momento. Probá de nuevo en unos minutos; no se cambió nada.",
  write: "No se pudo guardar. No se cambió nada.",
};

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

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className="mx-auto max-w-5xl px-5 py-8">
    <Link href="/admin/productos" className="font-semibold underline">Volver a productos</Link>
    <h1 className="mt-4 text-3xl font-semibold">Precios en dólares</h1>
    <p className="mt-2">
      {rate.data ? <>MEP vendedor aplicado: <strong>{pesos(rate.data.rate)}</strong> · {formatReservationDeadline(rate.data.applied_at)}</> : "Todavía no se aplicó ninguna cotización del MEP."}
      {" "}Contado = costo USD × MEP × (1 + %). Se actualiza cada 30 minutos.
    </p>
    {notice && <p role="status" className="mt-4 rounded-xl border border-sf-border bg-sf-surface p-3">{MESSAGES[notice]}</p>}

    <div className="mt-6 grid gap-3">
      {rows.map(row => <form key={row.id} action={saveUsdPricing} className="flex flex-wrap items-end gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4">
        <input type="hidden" name="productId" value={row.id}/>
        <div className="min-w-48 flex-1"><p className="font-semibold">{row.name}</p>
          <p className="text-sm">Contado {pesos(row.transfer_price)} · Lista {pesos(row.price)} · Costo {pesos(row.cost)}</p></div>
        <label className="grid gap-1 text-sm">Costo USD<input name="costUsd" inputMode="decimal" defaultValue={String(row.cost_usd)} className={field} required/></label>
        <label className="grid gap-1 text-sm">% ganancia<input name="markup" inputMode="decimal" defaultValue={String(row.markup_percent)} className={field} required/></label>
        <button className={button}>Guardar</button>
        <button name="clear" value="1" formNoValidate className={button}>Volver a pesos</button>
      </form>)}
      {!rows.length && <p>Ningún producto tiene precio en dólares todavía.</p>}
    </div>

    <form action={saveUsdPricing} className="mt-8 flex flex-wrap items-end gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4">
      <label className="grid min-w-64 flex-1 gap-1 text-sm">Pasar un producto a dólares
        <select name="productId" required className="h-11 rounded-xl border border-sf-border bg-sf-canvas px-3"><option value="">Elegí un producto</option>
          {(all.data ?? []).map(product => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Costo USD<input name="costUsd" inputMode="decimal" className={field} required/></label>
      <label className="grid gap-1 text-sm">% ganancia<input name="markup" inputMode="decimal" className={field} required/></label>
      <button className={button}>Agregar</button>
    </form>
  </section></main>;
}
