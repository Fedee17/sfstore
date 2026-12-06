"use client";

import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";
import { saveHomeBanner, type BannerFormState } from "@/app/admin/configuracion/banners/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { BANNER_LIMITS, BANNER_POSITION_LABELS, BANNER_POSITIONS, toLocalInput, type BannerPosition, type HomeBannerRow } from "@/lib/catalog/home-banners";
import { prepareProductImage } from "@/lib/products/client-image-preparation";
import { PRODUCT_IMAGE_ACCEPT } from "@/lib/products/product-image-files";

const field = "w-full rounded-2xl border border-sf-brown/25 bg-sf-surface px-4 py-3 outline-none focus:border-sf-olive";
const initial: BannerFormState = { status: "idle" };
type Kind = "desktop" | "mobile";

/** Create or edit a home banner. Photos are converted and compressed in the browser before upload. */
export function BannerForm({ banner }: { banner?: HomeBannerRow }) {
  const [state, action] = useActionState(saveHomeBanner, initial);
  const errors = state.status === "error" ? state.errors ?? {} : {};
  const [previews, setPreviews] = useState<Record<Kind, string | null>>({ desktop: banner?.image_desktop_url ?? null, mobile: banner?.image_mobile_url ?? null });
  const [preparing, setPreparing] = useState<Kind | null>(null);
  const [imageError, setImageError] = useState<Partial<Record<Kind, string>>>({});

  async function pick(kind: Kind, event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget, source = input.files?.[0];
    if (!source) return;
    setPreparing(kind); setImageError(current => ({ ...current, [kind]: undefined }));
    try {
      // Wide banners keep more detail than product photos: 1600 px on computer, 900 px on the phone.
      const file = await prepareProductImage(source, { maxSide: kind === "desktop" ? 1600 : 900 });
      const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
      setPreviews(current => ({ ...current, [kind]: URL.createObjectURL(file) }));
    } catch (error) {
      input.value = "";
      setImageError(current => ({ ...current, [kind]: error instanceof Error ? error.message : "No se pudo preparar la imagen." }));
    } finally { setPreparing(null); }
  }

  const error = (key: keyof typeof errors) => errors[key] ? <p role="alert" className="mt-1 text-sm font-semibold text-sf-danger">{errors[key]}</p> : null;
  return <form action={action} className="grid gap-6">
    {banner ? <input type="hidden" name="id" value={banner.id} /> : null}
    {state.status === "error" ? <p role="alert" className="rounded-2xl border border-sf-danger/30 bg-sf-surface p-4 font-semibold text-sf-danger">{state.message}</p> : null}

    <section className="grid gap-4 rounded-3xl border border-sf-brown/15 bg-sf-surface/80 p-5 sm:p-6">
      <h2 className="text-xl font-semibold">Texto</h2>
      <label className="grid gap-1 text-sm font-semibold">Título<input name="title" required maxLength={BANNER_LIMITS.title} defaultValue={banner?.title} className={field} />{error("title")}</label>
      <label className="grid gap-1 text-sm font-semibold">Texto debajo del título (opcional)<textarea name="subtitle" maxLength={BANNER_LIMITS.subtitle} rows={2} defaultValue={banner?.subtitle} className={field} />{error("subtitle")}</label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Texto del botón<input name="ctaLabel" required maxLength={BANNER_LIMITS.ctaLabel} defaultValue={banner?.cta_label ?? "Ver más"} className={field} />{error("ctaLabel")}</label>
        <label className="grid gap-1 text-sm font-semibold">Página a la que lleva<input name="ctaHref" required maxLength={BANNER_LIMITS.href} placeholder="/perfumes" defaultValue={banner?.cta_href} className={field} />
          <span className="text-xs font-normal text-sf-ink/60">Copiá la dirección desde la barra del navegador sin el dominio, por ejemplo /perfumes?genero=femenino.</span>{error("ctaHref")}</label>
      </div>
    </section>

    <section className="grid gap-4 rounded-3xl border border-sf-brown/15 bg-sf-surface/80 p-5 sm:p-6">
      <h2 className="text-xl font-semibold">Imágenes</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        {(["desktop", "mobile"] as const).map(kind => <div key={kind} className="grid content-start gap-2">
          <label className="grid gap-1 text-sm font-semibold">{kind === "desktop" ? "Imagen para computadora (horizontal)" : "Imagen para celular (vertical, opcional)"}
            <input type="file" name={`${kind}Image`} accept={PRODUCT_IMAGE_ACCEPT} required={kind === "desktop" && !banner} onChange={event => pick(kind, event)} className="text-sm font-normal" /></label>
          <span className="text-xs text-sf-ink/60">{kind === "desktop" ? "Ideal 1600 × 700 px o más ancha. El texto va sobre la izquierda." : "Ideal 900 × 1200 px. Si no cargás una, se usa la de computadora."}</span>
          {preparing === kind ? <p role="status" className="text-sm">Optimizando la imagen…</p> : null}
          {imageError[kind] ? <p role="alert" className="text-sm font-semibold text-sf-danger">{imageError[kind]}</p> : null}
          {error(`${kind}Image`)}
          {previews[kind] ? <img src={previews[kind]!} alt="" className={`rounded-2xl border border-sf-ink/10 object-cover ${kind === "desktop" ? "aspect-[16/7] w-full" : "aspect-[3/4] w-40"}`} /> : null}
          {kind === "mobile" && banner?.image_mobile_url ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="removeMobile" /> Quitar la imagen para celular</label> : null}
        </div>)}
      </div>
      <label className="grid gap-1 text-sm font-semibold">Descripción de la imagen<input name="imageAlt" required maxLength={BANNER_LIMITS.alt} defaultValue={banner?.image_alt} placeholder="Perfumes árabes para mujer" className={field} />
        <span className="text-xs font-normal text-sf-ink/60">La leen los lectores de pantalla y Google.</span>{error("imageAlt")}</label>
      <fieldset className="grid gap-2"><legend className="text-sm font-semibold">En computadora, mostrar de la imagen</legend>
        <div className="flex flex-wrap gap-3">{(Object.keys(BANNER_POSITIONS) as BannerPosition[]).map(position => <label key={position} className="flex min-h-11 items-center gap-2 rounded-full border border-sf-ink/15 bg-sf-surface px-4 text-sm">
          <input type="radio" name="position" value={position} defaultChecked={(banner?.desktop_position ?? "right") === position} /> {BANNER_POSITION_LABELS[position]}</label>)}</div>
        {error("position")}</fieldset>
    </section>

    <section className="grid gap-4 rounded-3xl border border-sf-brown/15 bg-sf-surface/80 p-5 sm:p-6">
      <h2 className="text-xl font-semibold">Cuándo se muestra</h2>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="active" defaultChecked={banner?.active ?? true} /> Activo</label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Desde (opcional)<input type="datetime-local" name="startsAt" defaultValue={toLocalInput(banner?.starts_at ?? null)} className={field} />{error("startsAt")}</label>
        <label className="grid gap-1 text-sm font-semibold">Hasta (opcional)<input type="datetime-local" name="endsAt" defaultValue={toLocalInput(banner?.ends_at ?? null)} className={field} />{error("endsAt")}</label>
      </div>
      <p className="text-xs text-sf-ink/60">Horario de Argentina. Sin fechas, se muestra mientras esté activo. Un cambio de fecha puede tardar hasta 5 minutos en verse en la tienda.</p>
    </section>

    <div className="flex flex-wrap gap-3">
      <PendingSubmitButton className="min-h-12 rounded-full bg-sf-heading px-6 font-semibold text-white disabled:opacity-60" disabled={preparing !== null} pendingLabel="Guardando…">{banner ? "Guardar cambios" : "Crear banner"}</PendingSubmitButton>
      <Link href="/admin/configuracion/banners" className="inline-flex min-h-12 items-center rounded-full border border-sf-ink/15 px-6 font-semibold">Cancelar</Link>
    </div>
  </form>;
}
