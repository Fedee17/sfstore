import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { requireAdminSession } from "@/lib/admin-session";
import { BANNER_STATUS_LABELS, bannerStatus, type BannerStatus, type HomeBannerRow } from "@/lib/catalog/home-banners";
import { listHomeBanners } from "@/services/home-banners";
import { deleteHomeBanner, moveHomeBanner, toggleHomeBanner } from "./actions";

const tone: Record<BannerStatus, string> = { active: "bg-sf-olive text-white", scheduled: "bg-sf-olive-soft text-sf-olive-strong", ended: "bg-black/10 text-sf-ink/70", paused: "bg-amber-100 text-amber-900" };
const when = (iso: string) => new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(iso));
const small = "inline-flex min-h-10 items-center rounded-full border border-sf-ink/15 bg-sf-surface px-4 text-sm font-semibold disabled:opacity-40";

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
    <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <Link href="/admin/configuracion" className="text-sm font-semibold text-sf-olive-strong underline-offset-4 hover:underline">← Datos de la tienda</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-4xl font-semibold">Banners de portada</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-sf-ink/65">Los banners que rotan arriba de todo en la página de inicio. Se muestran en este orden; los programados aparecen y se ocultan solos según sus fechas.</p></div>
        <Link href="/admin/configuracion/banners/nuevo" className="inline-flex min-h-12 items-center rounded-full bg-sf-heading px-6 font-semibold text-white">Nuevo banner</Link>
      </div>
      {query.guardado ? <p role="status" className="mt-6 rounded-2xl bg-sf-olive-soft p-4 font-semibold text-sf-olive-strong">Banner guardado. Ya se ve en la tienda.</p> : null}
      {query.borrado ? <p role="status" className="mt-6 rounded-2xl bg-sf-olive-soft p-4 font-semibold text-sf-olive-strong">Banner borrado.</p> : null}
      {query.error ? <p role="alert" className="mt-6 rounded-2xl border border-sf-danger/30 bg-sf-surface p-4 font-semibold text-sf-danger">No se pudo completar la acción. Recargá y probá de nuevo.</p> : null}

      {banners === null ? <p role="alert" className="mt-8 rounded-2xl border border-amber-300 bg-sf-surface p-5 text-amber-900">No pudimos leer los banners. La tienda sigue mostrando los banners de siempre.</p>
        : <>
          <p className="mt-8 text-sm font-semibold">{visible === 0 ? "Ahora no hay banners visibles: la portada se muestra sin banner." : `${visible} ${visible === 1 ? "banner visible" : "banners visibles"} ahora en la tienda.`}</p>
          <ol className="mt-4 grid gap-4">{banners.map((banner, index) => {
            const status = bannerStatus(banner, now);
            return <li key={banner.id} className="grid gap-4 rounded-3xl border border-sf-brown/15 bg-sf-surface/80 p-4 shadow-sm sm:grid-cols-[220px_1fr] sm:p-5">
              <img src={banner.image_desktop_url} alt={banner.image_alt} className="aspect-[16/7] w-full rounded-2xl border border-sf-ink/10 object-cover" />
              <div className="grid min-w-0 content-start gap-2">
                <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone[status]}`}>{BANNER_STATUS_LABELS[status]}</span><span className="text-xs text-sf-ink/60">Posición {index + 1}</span></div>
                <h2 className="text-lg font-semibold">{banner.title}</h2>
                {banner.subtitle ? <p className="text-sm text-sf-ink/70">{banner.subtitle}</p> : null}
                <p className="text-sm text-sf-ink/70">Botón «{banner.cta_label}» → <span className="break-all font-mono text-xs">{banner.cta_href}</span></p>
                <p className="text-xs text-sf-ink/60">{banner.starts_at || banner.ends_at ? `${banner.starts_at ? `Desde ${when(banner.starts_at)}` : "Sin fecha de inicio"} · ${banner.ends_at ? `hasta ${when(banner.ends_at)}` : "sin fecha de fin"}` : "Sin fechas: se muestra mientras esté activo."}{banner.image_mobile_url ? "" : " · Usa la misma imagen en celular."}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Link href={`/admin/configuracion/banners/${banner.id}`} className={small}>Editar</Link>
                  <form action={moveHomeBanner}><input type="hidden" name="id" value={banner.id} /><input type="hidden" name="direction" value="up" /><button className={small} disabled={index === 0} aria-label={`Subir «${banner.title}»`}>↑ Subir</button></form>
                  <form action={moveHomeBanner}><input type="hidden" name="id" value={banner.id} /><input type="hidden" name="direction" value="down" /><button className={small} disabled={index === banners!.length - 1} aria-label={`Bajar «${banner.title}»`}>↓ Bajar</button></form>
                  <form action={toggleHomeBanner}><input type="hidden" name="id" value={banner.id} /><input type="hidden" name="active" value={banner.active ? "false" : "true"} /><button className={small}>{banner.active ? "Pausar" : "Activar"}</button></form>
                  <form action={deleteHomeBanner}><input type="hidden" name="id" value={banner.id} /><input type="hidden" name="confirm" value="on" />
                    <PendingSubmitButton className={`${small} text-sf-danger`} pendingLabel="Borrando…" confirmMessage={`¿Borrar el banner «${banner.title}»? No se puede deshacer.`}>Borrar</PendingSubmitButton></form>
                </div>
              </div>
            </li>;
          })}</ol>
          {banners.length === 0 ? <p className="mt-4 text-sm text-sf-ink/65">Todavía no hay banners. Creá el primero.</p> : null}
        </>}
    </section>
  </main>;
}
