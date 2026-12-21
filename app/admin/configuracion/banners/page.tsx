import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { BannerDelete } from "@/components/admin/banners/banner-delete";
import { BannerFront } from "@/components/admin/banners/banner-front";
import { BannerScene } from "@/components/admin/banners/banner-scene";
import { BannerTags, type BannerTagValue } from "@/components/admin/banners/banner-tag";
import { Facts, dangerNote, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { requireAdminSession } from "@/lib/admin-session";
import { bannerDay, bannerNotice, bannerStatusTag, bannerWhen, destinationLabel, productSlug, type PublishedProduct } from "@/lib/admin/home-banner-view";
import { bannerStatus, visibleBanners, type HomeBannerRow } from "@/lib/catalog/home-banners";
import { listHomeBanners } from "@/services/home-banners";
import { moveHomeBanner, toggleHomeBanner } from "./actions";
import { bannerLinkOptions } from "./link-options";

const LIST = "/admin/configuracion/banners";
const doneNote = "rounded-2xl bg-sf-success-soft px-4 py-3 font-medium text-sf-success";
const UNPUBLISHED: BannerTagValue = { text: "Producto sin publicar", tone: "warning" };

/** Its status tag, plus a warning when the button opens a product that is no longer published. */
function tags(banner: HomeBannerRow, now: Date, products: PublishedProduct[]) {
  const slug = productSlug(banner.cta_href);
  // An empty catalog means it could not be read: no warning then.
  const unpublished = Boolean(slug && products.length && !products.some(product => product.slug === slug));
  return [bannerStatusTag(banner, now), unpublished ? UNPUBLISHED : null].filter(tag => tag !== null);
}

function Thumb({ banner, dim }: { banner: HomeBannerRow; dim: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={banner.image_desktop_url} alt="" className={"h-11 w-[76px] shrink-0 rounded-[9px] border border-sf-border object-cover" + (dim ? " opacity-45" : "")} />;
}

type Search = Promise<{ guardado?: string; cambiado?: string; borrado?: string; error?: string; orden?: string }>;
export default async function HomeBannersPage({ searchParams }: { searchParams: Search }) {
  await requireAdminSession();
  const query = await searchParams;
  const [banners, { destinations, products }] = await Promise.all([listHomeBanners().catch(() => null), bannerLinkOptions()]);
  const now = new Date();
  const sorting = query.orden === "1" && (banners?.length ?? 0) > 1;
  const saved = banners?.find(banner => banner.id === query.guardado), toggled = banners?.find(banner => banner.id === query.cambiado);
  const notice = saved ? bannerNotice("saved", saved, now) : query.guardado ? "Banner guardado." : toggled ? bannerNotice("toggled", toggled, now) : query.borrado ? "Banner borrado." : null;
  const showing = banners ? visibleBanners(banners, now) : [];

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className={adminUi.title}>Tienda online</h1>
      <Link href={`${LIST}/nuevo`} className={adminUi.primary}>Nuevo banner</Link>
    </header>
    {notice ? <p role="status" className={doneNote + " mt-6"}>{notice}</p> : null}
    {query.error ? <p role="alert" className={dangerNote + " mt-6"}>No se pudo completar la acción. Recargá y probá de nuevo.</p> : null}

    {banners === null ? <p role="alert" className={dangerNote + " mt-6"}>No pudimos leer los banners. La tienda sigue mostrando los banners de siempre.</p>
      : !banners.length ? <div className={adminUi.empty + " mt-6"}><p className="font-semibold text-sf-heading">Todavía no hay banners</p><p>Creá el primero.</p></div>
        : <>
          <BannerFront rows={banners} now={now.toISOString()} />
          <section aria-labelledby="banners-all" className="mt-9">
            <div className="flex items-center justify-between gap-3">
              <h2 id="banners-all" className={adminUi.subtitle}>Todos los banners</h2>
              {banners.length > 1 ? <Link href={sorting ? LIST : `${LIST}?orden=1`} replace scroll={false} className={adminUi.link}>{sorting ? "Listo" : "Cambiar orden"}</Link> : null}
            </div>
            <ol className={adminUi.list + " mt-2"}>{banners.map((banner, index) => {
              const status = bannerStatus(banner, now), list = tags(banner, now, products);
              if (sorting) return <li key={banner.id} className={rowItem + " flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5 sm:px-4"}>
                <span className="w-5 text-sf-muted tabular-nums">{index + 1}</span>
                {/* On a phone the title keeps the first line; tags and buttons go under it. */}
                <span className="min-w-0 flex-1 font-semibold wrap-anywhere max-sm:basis-[calc(100%-2rem)]">{banner.title}</span>
                <BannerTags list={list} className="max-sm:pl-8" />
                <span className="flex gap-2 max-sm:ml-auto">{(["up", "down"] as const).map(direction => <form key={direction} action={moveHomeBanner}>
                  <input type="hidden" name="id" value={banner.id} /><input type="hidden" name="direction" value={direction} />
                  <PendingSubmitButton pendingLabel="Moviendo…" disabled={direction === "up" ? index === 0 : index === banners.length - 1} aria-label={`${direction === "up" ? "Subir" : "Bajar"} «${banner.title}»`} className={adminUi.secondary + " w-[84px] px-0"}>{direction === "up" ? "Subir" : "Bajar"}</PendingSubmitButton>
                </form>)}</span>
              </li>;
              const label = destinationLabel(banner.cta_href, destinations, products);
              return <li key={banner.id} className={rowItem}><PanelButton panel={`banner-${banner.id}`} className={rowClass + " flex-wrap"}>
                <Thumb banner={banner} dim={status === "paused" || status === "ended"} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold wrap-anywhere">{banner.title}</span>
                  <span className="block text-[.9375rem] wrap-anywhere text-sf-muted">Lleva a {label ?? "otra página de la tienda"}{status === "active" && banner.ends_at ? ` · hasta ${bannerDay(banner.ends_at, now)}` : ""}</span>
                </span>
                {/* On a phone the tags go under the texts, so a long title keeps its width. */}
                <BannerTags list={list} className="max-sm:w-full max-sm:pl-[88px]" />
              </PanelButton></li>;
            })}</ol>
          </section>

          {banners.map((banner, index) => {
            const status = bannerStatus(banner, now), label = destinationLabel(banner.cta_href, destinations, products);
            const lastVisible = status === "active" && showing.length === 1, list = tags(banner, now, products);
            return <SidePanel key={banner.id} id={`banner-${banner.id}`} title={banner.title}>
              <BannerScene view="pc" desktop={banner.image_desktop_url} position={banner.desktop_position} alt={banner.image_alt} title={banner.title} subtitle={banner.subtitle} button={banner.cta_label} />
              {list.length ? <div className="mt-4 flex"><BannerTags list={list} /></div> : null}
              <div className="mt-4"><Facts rows={[
                banner.subtitle ? ["Texto debajo", banner.subtitle] : null,
                ["Botón", banner.cta_label],
                ["Lleva a", label ?? "Otra página de la tienda", banner.cta_href],
                ["Se ve", bannerWhen(banner, now)],
                ["Lugar en el orden", `${index + 1} de ${banners.length}`],
                ["Foto para celular", banner.image_mobile_url ? "Propia" : "La misma de computadora"],
              ]} /></div>
              {lastVisible ? <p className={adminUi.note + " mt-4"}>Es el único que se ve hoy. Si lo pausás, la portada queda sin banner.</p>
                : status === "ended" ? <p className={adminUi.note + " mt-4"}>Sus fechas ya pasaron. Para que vuelva a verse, cambialas en Editar.</p> : null}
              {list.includes(UNPUBLISHED) ? <p className={adminUi.note + " mt-4"}>El producto ya no está publicado: el botón lleva a una página que no existe.</p> : null}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link href={`${LIST}/${banner.id}`} className={adminUi.secondary}>Editar</Link>
                <form action={toggleHomeBanner}>
                  <input type="hidden" name="id" value={banner.id} /><input type="hidden" name="active" value={banner.active ? "false" : "true"} />
                  <PendingSubmitButton pendingLabel={banner.active ? "Pausando…" : "Activando…"} className={adminUi.secondary}>{banner.active ? "Pausar" : "Activar"}</PendingSubmitButton>
                </form>
                <BannerDelete id={banner.id} title={banner.title} lastVisible={lastVisible} />
              </div>
            </SidePanel>;
          })}
        </>}
  </section></main>;
}
