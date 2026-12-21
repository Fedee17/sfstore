// Home banners edited from the admin (table public.home_banners, 202611290009_home_banners.sql). Same limits as the
// table checks. Dates are entered and shown in Argentina time (UTC-03:00, no daylight saving).

export type HomeHeroSlide = {
  composition?: "continuous";
  desktopImagePosition?: string;
  imageSrc?: string;
  imageAlt?: string;
  imageSrcSet?: string;
  mobileImageSrc?: string;
  mobileImageSrcSet?: string;
  title: string;
  subtitle: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
};

export const BANNER_LIMITS = { title: 80, subtitle: 160, ctaLabel: 40, href: 200, alt: 120 } as const;
// Where the photo is anchored on a computer. "far-right" is the carousel default (right center), so it sends nothing.
export const BANNER_POSITIONS = { left: "left center", center: "center", right: "85% center", "far-right": "right center" } as const;
export type BannerPosition = keyof typeof BANNER_POSITIONS;
export const BANNER_POSITION_LABELS: Record<BannerPosition, string> = { left: "Izquierda", center: "Centro", right: "Derecha", "far-right": "Borde derecho" };
export type BannerStatus = "active" | "scheduled" | "ended" | "paused";
export const BANNER_STATUS_LABELS: Record<BannerStatus, string> = { active: "Visible", scheduled: "Programado", ended: "Vencido", paused: "Pausado" };

export type HomeBannerRow = {
  id: string; title: string; subtitle: string; cta_label: string; cta_href: string;
  image_desktop_url: string; image_mobile_url: string | null; image_alt: string; desktop_position: BannerPosition;
  sort_order: number; active: boolean; starts_at: string | null; ends_at: string | null;
};
export type HomeBannerInput = Pick<HomeBannerRow, "title" | "subtitle" | "cta_label" | "cta_href" | "image_alt" | "desktop_position" | "active" | "starts_at" | "ends_at">;
export type BannerField = "title" | "subtitle" | "ctaLabel" | "ctaHref" | "imageAlt" | "position" | "startsAt" | "endsAt";

/** A path of this store: starts with one slash, no scheme, no protocol-relative or backslash tricks, no spaces. */
export function isInternalHref(href: unknown): href is string {
  return typeof href === "string" && href.length <= BANNER_LIMITS.href && /^\/([^/\\]|$)/.test(href) && !/[\s\\]/.test(href);
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
/** «2026-12-01T00:00» typed in Argentina → ISO instant; null when empty; undefined when invalid. */
export function fromLocalInput(value: unknown): string | null | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  const m = LOCAL.exec(text);
  if (!m) return undefined;
  const date = new Date(`${text}:00-03:00`);
  if (Number.isNaN(date.getTime()) || Number(m[2]) > 12 || Number(m[3]) > 31 || Number(m[4]) > 23 || Number(m[5]) > 59) return undefined;
  // Reject rolled-over dates such as 31/02.
  const back = new Date(date.getTime() - 3 * 3_600_000).toISOString().slice(0, 16);
  return back === text ? date.toISOString() : undefined;
}

/** ISO instant → value for an <input type="datetime-local">, in Argentina time. */
export function toLocalInput(iso: string | null): string {
  return iso ? new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().slice(0, 16) : "";
}

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function parseBannerInput(form: Record<string, unknown>):
  { ok: true; value: HomeBannerInput } | { ok: false; errors: Partial<Record<BannerField, string>> } {
  const errors: Partial<Record<BannerField, string>> = {};
  const title = text(form.title), subtitle = text(form.subtitle), ctaLabel = text(form.ctaLabel), ctaHref = text(form.ctaHref), imageAlt = text(form.imageAlt);
  if (!title || title.length > BANNER_LIMITS.title) errors.title = `Escribí un título de hasta ${BANNER_LIMITS.title} caracteres.`;
  if (subtitle.length > BANNER_LIMITS.subtitle) errors.subtitle = `El texto puede tener hasta ${BANNER_LIMITS.subtitle} caracteres.`;
  if (!ctaLabel || ctaLabel.length > BANNER_LIMITS.ctaLabel) errors.ctaLabel = `Escribí el texto del botón, de hasta ${BANNER_LIMITS.ctaLabel} caracteres.`;
  if (!isInternalHref(ctaHref)) errors.ctaHref = "El enlace tiene que ser una página de la tienda, por ejemplo /perfumes.";
  if (!imageAlt || imageAlt.length > BANNER_LIMITS.alt) errors.imageAlt = `Describí la imagen en hasta ${BANNER_LIMITS.alt} caracteres.`;
  const position = text(form.position);
  if (!Object.hasOwn(BANNER_POSITIONS, position)) errors.position = "Elegí dónde se ubica la imagen.";
  const startsAt = fromLocalInput(form.startsAt), endsAt = fromLocalInput(form.endsAt);
  if (startsAt === undefined) errors.startsAt = "Revisá la fecha de inicio.";
  if (endsAt === undefined) errors.endsAt = "Revisá la fecha de fin.";
  else if (endsAt && startsAt && endsAt <= startsAt) errors.endsAt = "La fecha de fin tiene que ser posterior a la de inicio.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { title, subtitle, cta_label: ctaLabel, cta_href: ctaHref, image_alt: imageAlt, desktop_position: position as BannerPosition,
    active: form.active === "on" || form.active === true, starts_at: startsAt ?? null, ends_at: endsAt ?? null } };
}

export function bannerStatus(row: Pick<HomeBannerRow, "active" | "starts_at" | "ends_at">, now: Date): BannerStatus {
  if (!row.active) return "paused";
  if (row.starts_at && Date.parse(row.starts_at) > now.getTime()) return "scheduled";
  if (row.ends_at && Date.parse(row.ends_at) <= now.getTime()) return "ended";
  return "active";
}

export function visibleBanners<T extends HomeBannerRow>(rows: T[], now: Date): T[] {
  return rows.filter(row => bannerStatus(row, now) === "active").sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
}

// The original banners ship prepared sizes under /public/home; reuse them when a banner points there.
function localSrcSet(url: string) {
  const desktop = /^\/home\/([a-z0-9-]+)-desktop-1600\.webp$/.exec(url);
  if (desktop) return `/home/${desktop[1]}-desktop-960.webp 960w, /home/${desktop[1]}-desktop-1200.webp 1200w, ${url} 1600w`;
  const mobile = /^\/home\/([a-z0-9-]+)-mobile-768\.webp$/.exec(url);
  if (mobile) return `/home/${mobile[1]}-mobile-480.webp 480w, ${url} 768w`;
  return undefined;
}

export function toHeroSlide(row: HomeBannerRow): HomeHeroSlide {
  const mobile = row.image_mobile_url ?? row.image_desktop_url;
  const desktopSet = localSrcSet(row.image_desktop_url), mobileSet = row.image_mobile_url ? localSrcSet(row.image_mobile_url) : undefined;
  return {
    composition: "continuous",
    ...(row.desktop_position !== "far-right" && Object.hasOwn(BANNER_POSITIONS, row.desktop_position) ? { desktopImagePosition: BANNER_POSITIONS[row.desktop_position] } : {}),
    imageSrc: row.image_desktop_url,
    ...(desktopSet ? { imageSrcSet: desktopSet } : {}),
    mobileImageSrc: mobile,
    ...(mobileSet ? { mobileImageSrcSet: mobileSet } : {}),
    imageAlt: row.image_alt,
    title: row.title,
    subtitle: row.subtitle,
    primaryCtaLabel: row.cta_label,
    primaryCtaHref: row.cta_href,
  };
}

/** Shown only when the banners cannot be read, so the home never opens without its main banner. */
export const DEFAULT_HOME_SLIDES: HomeHeroSlide[] = [
  {
    composition: "continuous",
    imageSrc: "/home/femenino-desktop-1600.webp",
    imageSrcSet: "/home/femenino-desktop-960.webp 960w, /home/femenino-desktop-1200.webp 1200w, /home/femenino-desktop-1600.webp 1600w",
    mobileImageSrc: "/home/femenino-mobile-768.webp",
    mobileImageSrcSet: "/home/femenino-mobile-480.webp 480w, /home/femenino-mobile-768.webp 768w",
    imageAlt: "Perfumes árabes para mujer",
    title: "Un perfume que habla de vos.",
    subtitle: "Descubrí nuestra selección de perfumes árabes para mujer.",
    primaryCtaLabel: "Ver perfumes árabes",
    primaryCtaHref: "/perfumes?categoria=arabe&genero=femenino",
  },
  {
    composition: "continuous",
    desktopImagePosition: "85% center",
    imageSrc: "/home/masculino-desktop-1600.webp",
    imageSrcSet: "/home/masculino-desktop-960.webp 960w, /home/masculino-desktop-1200.webp 1200w, /home/masculino-desktop-1600.webp 1600w",
    mobileImageSrc: "/home/masculino-mobile-768.webp",
    mobileImageSrcSet: "/home/masculino-mobile-480.webp 480w, /home/masculino-mobile-768.webp 768w",
    imageAlt: "Perfumes árabes para hombre",
    title: "Perfumes para hacer sentir presencia.",
    subtitle: "Descubrí nuestra selección de perfumes árabes para hombre.",
    primaryCtaLabel: "Ver perfumes árabes",
    primaryCtaHref: "/perfumes?categoria=arabe&genero=masculino",
  },
];

/** Tag of the cached banner read; saving a banner expires it so the home shows the change at once. */
export const HOME_BANNERS_CACHE_TAG = "home-banners";
/** Uploaded banner images live in the product images bucket under this folder. */
export const BANNER_IMAGE_FOLDER = "banners";
export const BANNER_IMAGE_MAX_BYTES = 1_500_000;
export const BANNER_IMAGE_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;

/** Storage path of an image uploaded for a banner (banners/<id>/...), or null for anything else, such as /home images. */
export function bannerStoragePath(url: string): string | null {
  const marker = `/storage/v1/object/public/product-images/${BANNER_IMAGE_FOLDER}/`;
  const at = url.indexOf(marker);
  if (!url.startsWith("https://") || at < 0) return null;
  const path = url.slice(at + marker.length - BANNER_IMAGE_FOLDER.length - 1);
  return /^banners\/[0-9a-f-]{36}\/(desktop|mobile)-[0-9a-f]{16}\.(webp|jpg|png)$/.test(path) ? path : null;
}
