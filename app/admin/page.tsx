import Link from "next/link";
import { Suspense } from "react";
import { adminMoneyFromCents } from "@/lib/admin/money";
import { HomeInbox } from "@/components/admin/home-inbox";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon, type AdminIconName } from "@/components/admin/admin-icons";
import { requireAdminSession } from "@/lib/admin-session";
import { getAdminDashboardData } from "@/services/admin";

const methods: Record<string,string> = { cash:"Efectivo", transfer:"Transferencia", debit:"Débito", credit:"Crédito", card:"Tarjeta", qr:"QR", other:"Otro" };
const secondary = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition-colors hover:border-sf-olive/40 hover:bg-sf-olive-soft/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive";
const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-5";

export default async function AdminPage() {
  await requireAdminSession();
  let data: Awaited<ReturnType<typeof getAdminDashboardData>> | null = null;
  try { data = await getAdminDashboardData(); } catch { /* Keep operational shortcuts available when the report cannot be read. */ }
  const day = data ? new Date(data.day+"T12:00:00Z") : null;
  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{day ? "Hola, buen "+new Intl.DateTimeFormat("es-AR",{weekday:"long",timeZone:"UTC"}).format(day) : "Tu negocio hoy"}</h1>
          {day && <p className="mt-1 text-sm text-sf-muted">{new Intl.DateTimeFormat("es-AR",{day:"numeric",month:"long",timeZone:"UTC"}).format(day)} · esto pasó hoy</p>}
        </div>
        <nav aria-label="Acciones frecuentes" className="flex flex-wrap gap-2">
          <Link href="/admin/consulta" className={secondary}><AdminIcon name="search" className="size-4"/>Consultar producto</Link>
          <Link href="/admin/compras/nueva" className={secondary}><AdminIcon name="box" className="size-4"/>Cargar compra</Link>
        </nav>
      </div>
      {!data ? <p role="alert" className={panel+" mt-6 text-sf-danger"}>No se pudo completar el resumen. Los importes no están disponibles; podés seguir usando los accesos y reintentar la consulta.</p> : <>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Metric icon="receipt" tone="olive" label="Ventas de hoy" value={adminMoneyFromCents(data.confirmedCents)} detail={data.confirmedCount+(data.confirmedCount===1?" venta confirmada":" ventas confirmadas")} />
          <Metric icon="chart" tone="brown" label="Cobrado hoy" value={adminMoneyFromCents(data.receiptsCents)} detail={data.methods.length ? data.methods.map(row=>methods[row.method] ?? row.method).join(", ") : "Sin cobros con fecha de hoy"} />
          <section className="min-w-0 rounded-2xl bg-sf-deep p-5 text-sf-on-deep">
            <h2 className="text-sm text-sf-on-deep-muted">Pendiente de cobro del mes</h2>
            <p className="mt-2 break-words text-3xl font-semibold tracking-tight">{adminMoneyFromCents(data.pendingMonthCents)}</p>
            <p className="mt-1 text-xs text-sf-on-deep-muted">{data.pendingMonthCount} {data.pendingMonthCount===1?"venta":"ventas"} con saldo</p>
          </section>
        </div>
        {data.methods.length > 1 && <dl className="mt-3 flex flex-wrap gap-2 text-sm">{data.methods.map(row=><div key={row.method} className="flex gap-2 rounded-full border border-sf-border bg-sf-surface px-3 py-1"><dt className="text-sf-muted">{methods[row.method] ?? row.method}</dt><dd className="font-semibold">{adminMoneyFromCents(row.amountCents)}</dd></div>)}</dl>}
        {data.undatedMonthCents>0 && <p role="note" className="mt-3 text-sm font-semibold text-sf-brown">Hay {adminMoneyFromCents(data.undatedMonthCents)} aprobados sin fecha en ventas del mes. No se suman a los cobros de hoy.</p>}
        {data.reviewCount>0 && <p className="mt-3 text-sm">{data.reviewCount} ventas de hoy requieren revisar su conciliación.</p>}
        <p className="mt-3 text-xs text-sf-muted">Cobros registrados, sin certificar el neto de devoluciones; no es caja disponible ni ganancia.{data.provisional ? " Exclusiones de pruebas conocidas aplicadas." : ""} <Link className="font-semibold text-sf-olive underline-offset-2 hover:underline" href={"/admin/analytics?month="+data.month}>Ver informe mensual</Link></p>
      </>}
      <section className="mt-8">
        <h2 className="text-lg font-semibold">Para hacer hoy</h2>
        <Suspense fallback={<InboxFallback/>}><HomeInbox/></Suspense>
      </section>
    </section>
  </main>;
}
function InboxFallback() {
  return <p role="status" className={panel+" mt-3 text-sm text-sf-muted"}>Revisando encargos, pedidos web, reservas, stock y fichas…</p>;
}
function Metric({icon,tone,label,value,detail}:{icon:AdminIconName;tone:"olive"|"brown";label:string;value:string;detail:string}) {
  return <section className={panel}>
    <h2 className="flex items-center gap-2.5 text-sm text-sf-muted"><span aria-hidden="true" className={"grid size-8 place-items-center rounded-xl "+(tone==="olive"?"bg-sf-olive-soft text-sf-olive":"bg-sf-brown-soft text-sf-brown")}><AdminIcon name={icon} className="size-4"/></span>{label}</h2>
    <p className="mt-3 break-words text-3xl font-semibold tracking-tight">{value}</p>
    <p className="mt-1 text-xs text-sf-muted">{detail}</p>
  </section>;
}
