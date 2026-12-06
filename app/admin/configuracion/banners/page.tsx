import Link from "next/link";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { requireAdminSession } from "@/lib/admin-session";
import { BANNER_STATUS_LABELS, bannerStatus, type BannerStatus, type HomeBannerRow } from "@/lib/catalog/home-banners";
import { listHomeBanners } from "@/services/home-banners";
import { deleteHomeBanner, moveHomeBanner, toggleHomeBanner } from "./actions";

const tone: Record<BannerStatus, string> = { active: "bg-sf-success-soft text-sf-success", scheduled: "bg-sf-olive-soft text-sf-deep", ended: "bg-sf-canvas text-sf-muted", paused: "bg-sf-warning-soft text-sf-warning" };
const when = (iso: string) => new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(iso));
const secondary = "inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:opacity-40";

type Search = Promise<{ guardado?: string; borrado?: string; error?: string }>;
export default async function HomeBannersPage({ searchParams }: { searchParams: Search }) {
  await requireAdminSession();
  const query = await searchParams;
  let banners: HomeBannerRow[] | null = null;
  try { banners = await listHomeBanners(); } catch { banners = null; }
  const now = new Date();
  const visible = banners?.filter(b => bannerStatus(b, now) === "active").length ?? 0;

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <Link href="/admin/configuracion" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a datos de la tienda</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-semibold tracking-tight">Banners de portada</h1>
          <p className="mt-1 text-sm text-sf-muted">Rotan arriba de la portada en este orden; los programados aparecen y se ocultan solos.</p></div>
        <Link href="/admin/configuracion/banners/nuevo" className="inline-flex h-11 items-center gap-2 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong"><AdminIcon name="plus" className="size-4"/>Nuevo banner</Link>
      </div>
      {query.guardado ? <p role="status" className="mt-6 rounded-2xl bg-sf-success-soft p-4 text-sm font-semibold text-sf-success">Banner guardado. Ya se ve en la tienda.</p> : null}
      {query.borrado ? <p role="status" className="mt-6 rounded-2xl bg-sf-success-soft p-4 text-sm font-semibold text-sf-success">Banner borrado.</p> : null}
      {query.error ? <p role="alert" className="mt-6 rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">No se pudo completar la acción. Recargá y probá de nuevo.</p> : null}

      {banners === null ? <p role="alert" className="mt-6 rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">No pudimos leer los banners. La tienda sigue mostrando los banners de siempre.</p>
        : <>
          <p className="mt-6 text-sm font-semibold">{visible === 0 ? "Ahora no hay banners visibles: la portada se muestra sin banner." : `${visible} ${visible === 1 ? "banner visible" : "banners visibles"} ahora en la tienda.`}</p>
          <ol className="mt-3 grid gap-3">{banners.map((banner, index) => {
            const status = bannerStatus(banner, now);
            return <li key={banner.id} className="grid gap-4 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:grid-cols-[220px_1fr] sm:p-5">
              <img src={banner.image_desktop_url} alt={banner.image_alt} className="aspect-[16/7] w-full rounded-xl border border-sf-border object-cover" />
              <div className="grid min-w-0 content-start gap-2">
                <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone[status]}`}>{BANNER_STATUS_LABELS[status]}</span><span className="text-xs text-sf-muted">Posición {index + 1}</span></div>
                <h2 className="text-lg font-semibold">{banner.title}</h2>
                {banner.subtitle ? <p className="text-sm text-sf-muted">{banner.subtitle}</p> : null}
                <p className="text-sm text-sf-muted">Botón «{banner.cta_label}» → <span className="break-all font-mono text-xs">{banner.cta_href}</span></p>
                <p className="text-xs text-sf-muted">{banner.starts_at || banner.ends_at ? `${banner.starts_at ? `Desde ${when(banner.starts_at)}` : "Sin fecha de inicio"} · ${banner.ends_at ? `hasta ${when(banner.ends_at)}` : "sin fecha de fin"}` : "Sin fechas: se muestra mientras esté activo."}{banner.image_mobile_url ? "" : " · Usa la misma imagen en celular."}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Link href={`/admin/configuracion/banners/${banner.id}`} className={secondary}>Editar</Link>
                  <form action={moveHomeBanner}><input type="hidden" name="id" value={banner.id} /><input type="hidden" name="direction" value="up" /><button className={secondary} disabled={index === 0} aria-label={`Subir «${banner.title}»`}>↑ Subir</button></form>
                  <form action={moveHomeBanner}><input type="hidden" name="id" value={banner.id} /><input type="hidden" name="direction" value="down" /><button className={secondary} disabled={index === banners!.length - 1} aria-label={`Bajar «${banner.title}»`}>↓ Bajar</button></form>
                  <form action={toggleHomeBanner}><input type="hidden" name="id" value={banner.id} /><input type="hidden" name="active" value={banner.active ? "false" : "true"} /><button className={secondary}>{banner.active ? "Pausar" : "Activar"}</button></form>
                  <form action={deleteHomeBanner}><input type="hidden" name="id" value={banner.id} /><input type="hidden" name="confirm" value="on" />
                    <PendingSubmitButton className={`${secondary} text-sf-danger`} pendingLabel="Borrando…" confirmMessage={`¿Borrar el banner «${banner.title}»? No se puede deshacer.`}>Borrar</PendingSubmitButton></form>
                </div>
              </div>
            </li>;
          })}</ol>
          {banners.length === 0 ? <p className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">Todavía no hay banners. Creá el primero.</p> : null}
        </>}
    </section>
  </main>;
}
