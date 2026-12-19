import Link from "next/link";
import { Suspense } from "react";
import { HomeDay } from "@/components/admin/home-day";
import { HomeInbox } from "@/components/admin/home-inbox";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { RetryButton } from "@/components/admin/retry-button";
import { requireAdminSession } from "@/lib/admin-session";
import { getAdminDashboardData } from "@/services/admin";

const onPhoto = "inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-sf-surface/95 px-4 text-sm font-semibold whitespace-nowrap text-sf-heading transition-colors hover:bg-sf-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-highlight sm:flex-none";

function dayTitle(day: string) {
  const text = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(day + "T12:00:00Z")).replace(",", "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default async function AdminPage() {
  await requireAdminSession();
  let data: Awaited<ReturnType<typeof getAdminDashboardData>> | null = null;
  try { data = await getAdminDashboardData(); } catch { /* Keep operational shortcuts available when the report cannot be read. */ }
  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <div className="relative isolate flex flex-col justify-end overflow-hidden rounded-3xl bg-sf-night px-[18px] pt-[150px] pb-5 text-sf-on-deep shadow-sf-lift lg:min-h-[310px] lg:rounded-[28px] lg:px-[38px] lg:py-[34px]">
        <img src="/home/masculino-desktop-1200.webp" srcSet="/home/masculino-desktop-960.webp 960w, /home/masculino-desktop-1600.webp 1600w" sizes="(min-width: 1024px) 720px, 100vw" alt="" className="absolute inset-x-0 top-0 -z-20 h-2/3 w-full object-cover object-[74%_0] lg:left-auto lg:h-full lg:w-[72%] lg:object-[100%_58%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-sf-night from-36% via-sf-night/80 via-56% to-sf-night/5 to-84% lg:bg-linear-to-r lg:from-28% lg:via-sf-night/85 lg:via-44% lg:to-74%" />
        <h1 className="mb-3 text-[1.9375rem] leading-[1.05] font-bold tracking-[-.04em] text-sf-surface lg:text-[2.625rem]">{data ? dayTitle(data.day) : "Tu negocio hoy"}</h1>
        {data ? <HomeDay data={data} /> : <div role="alert" className="flex max-w-xl flex-wrap items-center justify-between gap-x-4 rounded-2xl bg-sf-danger-soft px-4 py-2 font-medium text-sf-danger"><span>No se pudo leer lo vendido y cobrado hoy.</span><RetryButton /></div>}
        <nav aria-label="Acciones frecuentes" className="mt-5 flex flex-wrap gap-2.5">
          <Link href="/admin/consulta" className={onPhoto}>Responder a un cliente</Link>
          <Link href="/admin/compras/nueva" className={onPhoto}>Cargar compra</Link>
        </nav>
      </div>
      <Suspense fallback={<InboxFallback/>}><HomeInbox salesToReview={data?.reviewCount ?? 0}/></Suspense>
    </section>
  </main>;
}
function InboxFallback() {
  return <section className="mt-8 lg:mt-10"><h2 className={adminUi.subtitle}>Para hacer ahora</h2><p role="status" className={adminUi.list+" mt-3 p-5 text-sf-muted"}>Revisando encargos, pedidos web, reservas, stock y fichas…</p></section>;
}
