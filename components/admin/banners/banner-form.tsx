"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type KeyboardEvent } from "react";
import { saveHomeBanner, type BannerFormState } from "@/app/admin/configuracion/banners/actions";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";
import { BannerScene, bannerSceneStyles as scene } from "@/components/admin/banners/banner-scene";
import { BannerTags } from "@/components/admin/banners/banner-tag";
import { More } from "@/components/admin/consulta/reply-parts";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { UnsavedChangesGuard } from "@/components/admin/unsaved-changes-guard";
import {
  bannerEditingEffect, bannerStatusTag, bannerWhen, destinationLabel, destinationMode, productHref,
  type BannerDestinationGroup, type PublishedProduct,
} from "@/lib/admin/home-banner-view";
import {
  BANNER_LIMITS, BANNER_POSITION_LABELS, BANNER_POSITIONS, fromLocalInput, parseBannerInput, toLocalInput,
  type BannerField, type BannerPosition, type HomeBannerRow,
} from "@/lib/catalog/home-banners";
import { prepareProductImage } from "@/lib/products/client-image-preparation";
import { PRODUCT_IMAGE_ACCEPT } from "@/lib/products/product-image-files";

const LIST = "/admin/configuracion/banners";
const initial: BannerFormState = { status: "idle" };
const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";
type Kind = "desktop" | "mobile";
type ErrorKey = BannerField | "desktopImage" | "mobileImage";
type Errors = Partial<Record<ErrorKey, string>>;
// The order of the error list follows the screen.
const ERROR_ORDER: ErrorKey[] = ["desktopImage", "mobileImage", "title", "subtitle", "ctaLabel", "ctaHref", "startsAt", "endsAt", "position", "imageAlt"];
const COPY = { title: "Título", subtitle: "Texto", ctaLabel: "Botón" } as const;
type CopyKey = keyof typeof COPY;

// The store switches to the phone banner below 640 px; the editor opens in that view on a phone.
const PHONE = "(max-width: 640px)";
const watchPhone = (change: () => void) => { const query = matchMedia(PHONE); query.addEventListener("change", change); return () => query.removeEventListener("change", change); };

/** Grows a text written on the banner where the browser does not size fields to their content. */
function grow(element: HTMLTextAreaElement | null) {
  if (!element || CSS.supports("field-sizing", "content")) return;
  element.style.height = "auto";
  element.style.height = element.scrollHeight + "px";
}

/** Where a field lives, to focus it from the error list; a folded field opens first. */
function goTo(id: string) {
  const element = document.getElementById(id);
  const fold = element?.closest("details");
  if (fold) fold.open = true;
  element?.focus();
}

/**
 * Create or edit a home banner on the banner itself: the texts are written over the photo, with the store look in
 * «Computadora» or «Celular». Photos are converted and compressed in the browser before upload.
 */
export function BannerForm({ banner, destinations, products, now }: { banner?: HomeBannerRow; destinations: BannerDestinationGroup[]; products: PublishedProduct[]; now: string }) {
  const [state, action] = useActionState(saveHomeBanner, initial);
  const today = new Date(now);
  const phone = useSyncExternalStore(watchPhone, () => matchMedia(PHONE).matches, () => false);
  const [chosenView, setView] = useState<"pc" | "cel" | null>(null);
  const view = chosenView ?? (phone ? "cel" : "pc");

  const [copy, setCopy] = useState({ title: banner?.title ?? "", subtitle: banner?.subtitle ?? "", ctaLabel: banner?.cta_label ?? "Ver más" });
  const [focused, setFocused] = useState<CopyKey | null>(null);
  const savedHref = banner?.cta_href ?? "";
  const savedMode = destinationMode(savedHref, destinations, products);
  const [mode, setMode] = useState(savedMode);
  const [productName, setProductName] = useState(savedMode === "producto" ? destinationLabel(savedHref, destinations, products) ?? "" : "");
  const [freeHref, setFreeHref] = useState(savedMode === "libre" ? savedHref : "");
  const product = products.find(item => item.name === productName.trim());
  const ctaHref = mode === "producto" ? (product ? productHref(product.slug) : "") : mode === "libre" ? freeHref.trim() : mode;
  // A new banner describes its photo with the name of the page it opens, until it is written by hand.
  const [ownAlt, setOwnAlt] = useState(banner ? banner.image_alt : null);
  const alt = ownAlt ?? destinationLabel(ctaHref, destinations, products) ?? "";
  const [position, setPosition] = useState<BannerPosition>(banner?.desktop_position ?? "right");
  const [active, setActive] = useState(banner?.active ?? true);
  const [dates, setDates] = useState({ startsAt: toLocalInput(banner?.starts_at ?? null), endsAt: toLocalInput(banner?.ends_at ?? null) });

  const desktopInput = useRef<HTMLInputElement>(null), mobileInput = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Record<Kind, string | null>>({ desktop: banner?.image_desktop_url ?? null, mobile: banner?.image_mobile_url ?? null });
  const [preparing, setPreparing] = useState<Kind | null>(null);
  const [removedMobile, setRemovedMobile] = useState<{ url: string | null; file: File | null } | null>(null);

  // Server errors replace the list; each one goes away when its field is corrected.
  const [errors, setErrors] = useState<Errors>({});
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) { setSeenState(state); setErrors(state.status === "error" ? state.errors ?? {} : {}); }
  const clear = (...keys: ErrorKey[]) => setErrors(current => keys.some(key => current[key]) ? Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key as ErrorKey))) : current);

  const fieldOf = (key: ErrorKey) => key === "desktopImage" || key === "mobileImage" ? "banner-photo"
    : key === "ctaHref" ? (mode === "producto" ? "banner-product" : mode === "libre" ? "banner-href" : "banner-destination")
      : key === "position" ? `banner-position-${position}` : `banner-${key}`;
  const listed = ERROR_ORDER.filter(key => errors[key]);
  const firstError = state.status === "error" ? ERROR_ORDER.find(key => state.errors?.[key]) : undefined;
  useEffect(() => { if (firstError) goTo(fieldOf(firstError)); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- only after each answer of the server

  const startsAt = fromLocalInput(dates.startsAt) ?? null, endsAt = fromLocalInput(dates.endsAt) ?? null;
  const dated = { active, starts_at: startsAt, ends_at: endsAt };
  const backwards = Boolean(startsAt && endsAt && endsAt <= startsAt);
  const tag = banner ? bannerStatusTag(dated, today) : null;

  function check(): Errors {
    const parsed = parseBannerInput({ ...copy, ctaHref, imageAlt: alt, position, ...dates, active: active ? "on" : undefined });
    const found: Errors = parsed.ok ? {} : { ...parsed.errors };
    if (!photos.desktop) found.desktopImage = "Elegí la imagen para computadora.";
    if (!mode) found.ctaHref = "Elegí a dónde lleva el botón.";
    else if (mode === "producto" && !product) found.ctaHref = "Elegí un producto de la lista.";
    return found;
  }

  async function pick(kind: Kind, event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget, source = input.files?.[0];
    if (!source) return;
    setPreparing(kind); clear("desktopImage", "mobileImage");
    try {
      // Wide banners keep more detail than product photos: 1600 px on computer, 900 px on the phone.
      const file = await prepareProductImage(source, { maxSide: kind === "desktop" ? 1600 : 900 });
      const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
      setPhotos(current => ({ ...current, [kind]: URL.createObjectURL(file) }));
      if (kind === "mobile") setRemovedMobile(null);
    } catch (error) {
      input.value = "";
      setErrors(current => ({ ...current, [`${kind}Image`]: error instanceof Error ? error.message : "No se pudo preparar la imagen." }));
    } finally { setPreparing(null); }
  }

  function removeMobile() {
    const input = mobileInput.current!;
    setRemovedMobile({ url: photos.mobile, file: input.files?.[0] ?? null });
    input.value = "";
    setPhotos(current => ({ ...current, mobile: null }));
  }
  function restoreMobile() {
    if (!removedMobile) return;
    if (removedMobile.file) { const transfer = new DataTransfer(); transfer.items.add(removedMobile.file); mobileInput.current!.files = transfer.files; }
    setPhotos(current => ({ ...current, mobile: removedMobile.url }));
    setRemovedMobile(null);
  }

  const cel = view === "cel", target: Kind = cel && photos.desktop ? "mobile" : "desktop";
  const next: Record<CopyKey, string> = { title: "banner-subtitle", subtitle: "banner-ctaLabel", ctaLabel: "banner-destination" };
  const copyField = (key: CopyKey) => ({
    id: `banner-${key}`, name: key, value: copy[key], maxLength: BANNER_LIMITS[key], "aria-label": key === "subtitle" ? "Texto debajo del título (opcional)" : key === "title" ? "Título" : "Texto del botón",
    "aria-invalid": errors[key] ? true : undefined, className: scene.editable,
    onFocus: () => setFocused(key), onBlur: () => setFocused(null),
    // Banner texts are one paragraph: Enter goes to the next text.
    onKeyDown: (event: KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); goTo(next[key]); } },
    onChange: (event: ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => { setCopy(current => ({ ...current, [key]: event.target.value })); clear(key); if (event.target instanceof HTMLTextAreaElement) grow(event.target); },
  });

  return <form action={action} noValidate className="grid gap-0" onSubmit={event => {
    const found = check();
    if (!Object.keys(found).length) return;
    event.preventDefault();
    setErrors(found);
    goTo(fieldOf(ERROR_ORDER.find(key => found[key])!));
  }}>
    <UnsavedChangesGuard dirty={position !== (banner?.desktop_position ?? "right") || removedMobile !== null} />
    {banner ? <input type="hidden" name="id" value={banner.id} /> : null}
    <input type="hidden" name="ctaHref" value={ctaHref} />
    <input type="hidden" name="position" value={position} />
    {removedMobile && banner?.image_mobile_url && !photos.mobile ? <input type="hidden" name="removeMobile" value="on" /> : null}
    <input ref={desktopInput} type="file" name="desktopImage" accept={PRODUCT_IMAGE_ACCEPT} hidden onChange={event => pick("desktop", event)} />
    <input ref={mobileInput} type="file" name="mobileImage" accept={PRODUCT_IMAGE_ACCEPT} hidden onChange={event => pick("mobile", event)} />

    <Link href={LIST} className="-ml-1 inline-flex min-h-11 w-fit items-center gap-1 font-semibold text-sf-muted hover:text-sf-heading"><AdminIcon name="chevron" className="size-4 rotate-90" />Volver a banners</Link>
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
      <h1 className={adminUi.title}>{banner ? "Editar banner" : "Nuevo banner"}</h1>
      {tag ? <BannerTags list={[tag]} /> : null}
      <div role="group" aria-label="Ver cómo queda en" className="flex w-full gap-2 sm:ml-auto sm:w-auto">
        {(["pc", "cel"] as const).map(option => <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={adminUi.chip}>{option === "pc" ? "Computadora" : "Celular"}</button>)}
      </div>
    </div>

    <div className="mt-5">
      <BannerScene view={view} desktop={photos.desktop} mobile={photos.mobile} position={position} alt={alt}
        title={<textarea ref={grow} rows={1} placeholder="Escribí el título" {...copyField("title")} />}
        subtitle={<textarea ref={grow} rows={1} placeholder="Texto debajo (opcional)" {...copyField("subtitle")} />}
        button={<input placeholder="Texto del botón" {...copyField("ctaLabel")} />}
        overlay={<button id="banner-photo" type="button" disabled={preparing !== null}
          onClick={() => (target === "mobile" ? mobileInput : desktopInput).current?.click()} className={adminUi.secondary + " absolute top-3.5 right-3.5 z-[3]"}>
          {preparing ? "Optimizando la imagen…" : target === "mobile" ? (photos.mobile ? "Cambiar foto vertical" : "Poner foto vertical") : photos.desktop ? "Cambiar foto" : "Elegir foto"}
        </button>} />
    </div>
    <div className="mt-1 flex min-h-11 flex-wrap items-center justify-between gap-x-4 text-[.9375rem] text-sf-muted">
      <span aria-live="polite">{focused ? `${COPY[focused]}: ${copy[focused].length} de ${BANNER_LIMITS[focused]}` : "Tocá un texto para cambiarlo"}</span>
      <span className="flex flex-wrap items-center gap-x-2.5">{target === "mobile"
        ? photos.mobile ? <>Ideal 900 × 1200 px<button type="button" onClick={removeMobile} className={adminUi.link}>Quitar foto vertical</button></>
          : removedMobile ? <>Usa la foto de computadora<button type="button" onClick={restoreMobile} className={adminUi.link}>Volver a poner la vertical</button></>
            : "Usa la foto de computadora · ideal 900 × 1200 px"
        : "Ideal 1600 × 700 px o más ancha"}</span>
    </div>

    {listed.length || state.status === "error" ? <div role="alert" className={dangerNote + " mt-2 grid justify-items-start"}>
      {state.status === "error" && !listed.length ? <p>{state.message}</p> : null}
      {listed.map(key => <button key={key} type="button" onClick={() => goTo(fieldOf(key))} className="min-h-11 text-left font-semibold underline decoration-sf-danger/30 underline-offset-4">{errors[key]}</button>)}
    </div> : null}

    <div className="mt-5 grid items-end gap-3.5 sm:grid-cols-2">
      <label className={label}>El botón lleva a
        <select id="banner-destination" value={mode} aria-invalid={errors.ctaHref && !["producto", "libre"].includes(mode) ? true : undefined}
          onChange={event => { const value = event.target.value; setMode(value); clear("ctaHref"); if (value === "producto" || value === "libre") requestAnimationFrame(() => goTo(value === "producto" ? "banner-product" : "banner-href")); }} className={adminUi.field}>
          <option value="">Elegir página</option>
          {destinations.map(group => <optgroup key={group.label} label={group.label}>{group.options.map(option => <option key={option.href} value={option.href}>{option.label}</option>)}</optgroup>)}
          <optgroup label="Otro lugar"><option value="producto">Un producto</option><option value="libre">Otra dirección de la tienda</option></optgroup>
        </select>
      </label>
      {mode === "producto" ? <label className={label}>Producto
        <input id="banner-product" list="banner-products" value={productName} autoComplete="off" placeholder="Buscar por nombre" aria-invalid={errors.ctaHref ? true : undefined}
          onChange={event => { setProductName(event.target.value); clear("ctaHref"); }} className={adminUi.field} />
        <datalist id="banner-products">{products.map(item => <option key={item.slug} value={item.name} />)}</datalist>
      </label> : mode === "libre" ? <label className={label}>Dirección dentro de la tienda
        <input id="banner-href" value={freeHref} maxLength={BANNER_LIMITS.href} autoComplete="off" placeholder="/perfumes" aria-invalid={errors.ctaHref ? true : undefined}
          onChange={event => { setFreeHref(event.target.value); clear("ctaHref"); }} className={adminUi.field} />
      </label> : null}
    </div>

    <More title="Cuándo se ve" hint={active ? bannerWhen(dated, today) : "Pausado"} className="mt-6">
      <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" name="active" checked={active} onChange={event => setActive(event.target.checked)} className="size-5 accent-sf-olive" />Mostrar en la tienda</label>
      <div className="mt-2 grid items-end gap-3.5 sm:grid-cols-2">
        <label className={label}>Desde (opcional)<input id="banner-startsAt" type="datetime-local" name="startsAt" value={dates.startsAt} aria-invalid={errors.startsAt ? true : undefined}
          onChange={event => { setDates(current => ({ ...current, startsAt: event.target.value })); clear("startsAt", "endsAt"); }} className={adminUi.field} /></label>
        <label className={label}>Hasta (opcional)<input id="banner-endsAt" type="datetime-local" name="endsAt" value={dates.endsAt} aria-invalid={errors.endsAt ? true : undefined}
          onChange={event => { setDates(current => ({ ...current, endsAt: event.target.value })); clear("endsAt"); }} className={adminUi.field} /></label>
      </div>
      <p className="mt-3 text-[.9375rem] text-sf-muted">Hora de Argentina. Un cambio puede tardar hasta 5 minutos en verse.</p>
    </More>
    <More title="Parte de la foto en computadora" hint={BANNER_POSITION_LABELS[position]}>
      <div role="group" aria-label="Parte de la foto que se ve en computadora" className="flex flex-wrap gap-2">
        {(Object.keys(BANNER_POSITIONS) as BannerPosition[]).map(option => <button key={option} id={`banner-position-${option}`} type="button" aria-pressed={position === option}
          onClick={() => { setPosition(option); setView("pc"); clear("position"); }} className={adminUi.chip}>{BANNER_POSITION_LABELS[option]}</button>)}
      </div>
    </More>
    <More title="Descripción de la foto" hint={alt || "Sin escribir"} className="border-b">
      <label className={label}>Qué se ve en la foto
        <input id="banner-imageAlt" name="imageAlt" value={alt} maxLength={BANNER_LIMITS.alt} placeholder="Perfumes árabes para mujer" aria-invalid={errors.imageAlt ? true : undefined}
          onChange={event => { setOwnAlt(event.target.value); clear("imageAlt"); }} className={adminUi.field} />
        <span className="text-sm font-normal text-sf-muted">La leen Google y los lectores de pantalla.</span>
      </label>
    </More>

    <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex flex-wrap items-center gap-2.5 border-t border-sf-border bg-sf-canvas px-4 py-3.5 sm:-mx-8 sm:px-8">
      <span className={"mr-auto w-full text-[.9375rem] sm:w-auto " + (backwards ? "font-semibold text-sf-danger" : "text-sf-muted")}>{backwards ? "La fecha de fin es anterior a la de inicio" : bannerEditingEffect(dated, today)}</span>
      <Link href={LIST} className={adminUi.secondary + " flex-1 sm:flex-none"}>Cancelar</Link>
      <PendingSubmitButton pendingLabel="Guardando…" disabled={preparing !== null} className={adminUi.primary + " flex-1 sm:flex-none"}>{banner ? "Guardar cambios" : "Crear banner"}</PendingSubmitButton>
    </div>
  </form>;
}
