"use client";

import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";
import { saveHomeBanner, type BannerFormState } from "@/app/admin/configuracion/banners/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { BANNER_LIMITS, BANNER_POSITION_LABELS, BANNER_POSITIONS, toLocalInput, type BannerPosition, type HomeBannerRow } from "@/lib/catalog/home-banners";
import { prepareProductImage } from "@/lib/products/client-image-preparation";
import { PRODUCT_IMAGE_ACCEPT } from "@/lib/products/product-image-files";

const input = "h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none focus:border-sf-olive";
const textarea = "min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none focus:border-sf-olive";
const field = "grid min-w-0 content-start gap-2 text-sm font-semibold";
const hint = "text-xs font-normal text-sf-muted";
const box = "grid gap-4 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-6";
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
    {state.status === "error" ? <p role="alert" className="rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">{state.message}</p> : null}

    <section className={box}>
      <h2 className="text-lg font-semibold">Texto</h2>
      <label className={field}>Título<input name="title" required maxLength={BANNER_LIMITS.title} defaultValue={banner?.title} className={input} />{error("title")}</label>
      <label className={field}>Texto debajo del título (opcional)<textarea name="subtitle" maxLength={BANNER_LIMITS.subtitle} rows={2} defaultValue={banner?.subtitle} className={textarea} />{error("subtitle")}</label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={field}>Texto del botón<input name="ctaLabel" required maxLength={BANNER_LIMITS.ctaLabel} defaultValue={banner?.cta_label ?? "Ver más"} className={input} />{error("ctaLabel")}</label>
        <label className={field}>Página a la que lleva<input name="ctaHref" required maxLength={BANNER_LIMITS.href} placeholder="/perfumes" defaultValue={banner?.cta_href} className={input} />
          <span className={hint}>Sin el dominio, por ejemplo /perfumes?genero=femenino.</span>{error("ctaHref")}</label>
      </div>
    </section>

    <section className={box}>
      <h2 className="text-lg font-semibold">Imágenes</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        {(["desktop", "mobile"] as const).map(kind => <div key={kind} className="grid content-start gap-2">
          <label className={field}>{kind === "desktop" ? "Imagen para computadora (horizontal)" : "Imagen para celular (vertical, opcional)"}
            <input type="file" name={`${kind}Image`} accept={PRODUCT_IMAGE_ACCEPT} required={kind === "desktop" && !banner} onChange={event => pick(kind, event)} className="min-w-0 text-sm font-normal file:mr-3 file:h-10 file:rounded-xl file:border file:border-sf-border file:bg-sf-surface file:px-3 file:font-semibold file:text-sf-olive" /></label>
          <span className={hint}>{kind === "desktop" ? "Ideal 1600 × 700 px o más ancha. El texto va sobre la izquierda." : "Ideal 900 × 1200 px. Si no cargás una, se usa la de computadora."}</span>
          {preparing === kind ? <p role="status" className="text-sm">Optimizando la imagen…</p> : null}
          {imageError[kind] ? <p role="alert" className="text-sm font-semibold text-sf-danger">{imageError[kind]}</p> : null}
          {error(`${kind}Image`)}
          {previews[kind] ? <img src={previews[kind]!} alt="" className={`rounded-xl border border-sf-border object-cover ${kind === "desktop" ? "aspect-[16/7] w-full" : "aspect-[3/4] w-40"}`} /> : null}
          {kind === "mobile" && banner?.image_mobile_url ? <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="removeMobile" className="size-5 accent-sf-olive" /> Quitar la imagen para celular</label> : null}
        </div>)}
      </div>
      <label className={field}>Descripción de la imagen<input name="imageAlt" required maxLength={BANNER_LIMITS.alt} defaultValue={banner?.image_alt} placeholder="Perfumes árabes para mujer" className={input} />
        <span className={hint}>La leen los lectores de pantalla y Google.</span>{error("imageAlt")}</label>
      <fieldset className="grid gap-2"><legend className="text-sm font-semibold">En computadora, mostrar de la imagen</legend>
        <div className="flex flex-wrap gap-3">{(Object.keys(BANNER_POSITIONS) as BannerPosition[]).map(position => <label key={position} className="flex min-h-11 items-center gap-2 rounded-xl border border-sf-border bg-sf-canvas px-4 text-sm has-checked:border-sf-olive has-checked:bg-sf-olive-soft">
          <input type="radio" name="position" className="accent-sf-olive" value={position} defaultChecked={(banner?.desktop_position ?? "right") === position} /> {BANNER_POSITION_LABELS[position]}</label>)}</div>
        {error("position")}</fieldset>
    </section>

    <section className={box}>
      <h2 className="text-lg font-semibold">Cuándo se muestra</h2>
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="active" className="size-5 accent-sf-olive" defaultChecked={banner?.active ?? true} /> Activo</label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={field}>Desde (opcional)<input type="datetime-local" name="startsAt" defaultValue={toLocalInput(banner?.starts_at ?? null)} className={input} />{error("startsAt")}</label>
        <label className={field}>Hasta (opcional)<input type="datetime-local" name="endsAt" defaultValue={toLocalInput(banner?.ends_at ?? null)} className={input} />{error("endsAt")}</label>
      </div>
      <p className={hint}>Horario de Argentina. Sin fechas, se muestra mientras esté activo. Un cambio puede tardar hasta 5 minutos en verse.</p>
    </section>

    <div className="flex flex-wrap gap-3">
      <PendingSubmitButton className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong disabled:opacity-60" disabled={preparing !== null} pendingLabel="Guardando…">{banner ? "Guardar cambios" : "Crear banner"}</PendingSubmitButton>
      <Link href="/admin/configuracion/banners" className="inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40">Cancelar</Link>
    </div>
  </form>;
}
