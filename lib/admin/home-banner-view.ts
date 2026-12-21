// What the Banners window shows about the home banners: named destinations taken from the store menu, dates in
// Argentina time and the front on any future date. Pure: the store rules stay in lib/catalog/home-banners.ts.
import { PERFUME_GENDER_OPTIONS } from "../catalog/attribute-config.ts";
import { bannerStatus, toLocalInput, visibleBanners, type HomeBannerRow } from "../catalog/home-banners.ts";

export type BannerDestination = { href: string; label: string };
export type BannerDestinationGroup = { label: string; options: BannerDestination[] };
export type MenuCategory = { label: string; hrefValue: string };
export type PublishedProduct = { name: string; slug: string };
type DatedBanner = Pick<HomeBannerRow, "active" | "starts_at" | "ends_at">;

// «Femenino» is «para mujer» in the store copy; a gender without words here is left out of the list.
const GENDER_WORDS: Record<string, string> = { femenino: "para mujer", masculino: "para hombre", unisex: "unisex" };
const genders = Object.keys(GENDER_WORDS).filter(value => PERFUME_GENDER_OPTIONS.some(option => option.value === value));
const plural = (word: string) => /[aeiouáéíóú]$/i.test(word) ? word + "s" : word + "es";
const PRODUCT_PATH = "/producto/";

/** The pages a banner button can open: perfumes by category and gender, the Mates menu (only the categories with products) and other pages. */
export function bannerDestinations({ perfumeCategories, mateCategories }: { perfumeCategories: readonly MenuCategory[]; mateCategories: readonly MenuCategory[] }): BannerDestinationGroup[] {
  const perfumes: BannerDestination[] = [{ href: "/perfumes", label: "Todos los perfumes" }];
  for (const category of perfumeCategories) {
    const name = `Perfumes ${plural(category.label.toLocaleLowerCase("es"))}`;
    perfumes.push({ href: `/perfumes?categoria=${category.hrefValue}`, label: name });
    for (const gender of genders) perfumes.push({ href: `/perfumes?categoria=${category.hrefValue}&genero=${gender}`, label: `${name} ${GENDER_WORDS[gender]}` });
  }
  for (const gender of genders) perfumes.push({ href: `/perfumes?genero=${gender}`, label: `Perfumes ${GENDER_WORDS[gender]}` });
  return [
    { label: "Perfumes", options: perfumes },
    { label: "Matero", options: [{ href: "/mates", label: "Todo matero" }, ...mateCategories.map(category => ({ href: `/mates?categoria=${category.hrefValue}`, label: category.label }))] },
    { label: "Más páginas", options: [{ href: "/accesorios", label: "Accesorios" }, { href: "/#regalos", label: "Regalos de la portada" }, { href: "/ayuda", label: "Ayuda" }] },
  ];
}

export const productHref = (slug: string) => PRODUCT_PATH + slug;
export function productSlug(href: string) {
  return href.startsWith(PRODUCT_PATH) && href.length > PRODUCT_PATH.length ? href.slice(PRODUCT_PATH.length) : null;
}

const listed = (href: string, groups: readonly BannerDestinationGroup[]) => groups.flatMap(group => group.options).find(option => option.href === href);
const product = (href: string, products: readonly PublishedProduct[]) => {
  const slug = productSlug(href);
  return slug ? products.find(item => item.slug === slug) : undefined;
};

/** «Perfumes árabes para mujer» or the product name; null when the address is not in the list (it is shown as written). */
export function destinationLabel(href: string, groups: readonly BannerDestinationGroup[], products: readonly PublishedProduct[]) {
  return listed(href, groups)?.label ?? product(href, products)?.name ?? null;
}

/** How the editor opens a saved address: a page of the list, «producto», or «libre» with the text as written. */
export function destinationMode(href: string, groups: readonly BannerDestinationGroup[], products: readonly PublishedProduct[]) {
  if (!href) return "";
  if (listed(href, groups)) return href;
  return product(href, products) ? "producto" : "libre";
}

/** «jue 24/12 20:00» in Argentina time: the time only when it is not midnight, the year only when it is not this one. */
export function bannerDay(iso: string, now: Date) {
  const local = toLocalInput(iso), [year, month, day] = local.slice(0, 10).split("-").map(Number), time = local.slice(11);
  const weekday = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "short" }).format(new Date(local.slice(0, 10) + "T12:00:00Z")).replace(".", "");
  const otherYear = local.slice(0, 4) !== toLocalInput(now.toISOString()).slice(0, 4);
  return `${weekday} ${day}/${month}${otherYear ? "/" + String(year).slice(2) : ""}${time === "00:00" ? "" : " " + time}`;
}

/** When the banner shows, ignoring the switch: «Siempre», «Desde …», «Hasta …» or both. */
export function bannerWhen(row: DatedBanner, now: Date) {
  const from = row.starts_at ? bannerDay(row.starts_at, now) : null, to = row.ends_at ? bannerDay(row.ends_at, now) : null;
  if (from && to) return `Desde ${from} hasta ${to}`;
  return from ? `Desde ${from}` : to ? `Hasta ${to}` : "Siempre";
}

/** Future moments where the front changes: the start or end of a banner that is on. */
export function bannerChangeDates(rows: readonly DatedBanner[], now: Date) {
  const moments = rows.filter(row => row.active).flatMap(row => [row.starts_at, row.ends_at])
    .filter((value): value is string => Boolean(value) && Date.parse(value!) > now.getTime()).map(value => new Date(value).toISOString());
  return [...new Set(moments)].sort();
}

/** The front without any banner: now, or from the first future date where it happens. */
export function frontGap(rows: readonly HomeBannerRow[], now: Date): { kind: "now" } | { kind: "from"; at: string } | null {
  if (!rows.length) return null;
  if (!visibleBanners([...rows], now).length) return { kind: "now" };
  const at = bannerChangeDates(rows, now).find(moment => !visibleBanners([...rows], new Date(moment)).length);
  return at ? { kind: "from", at } : null;
}

/** The line shown after saving a banner or switching it on or off. */
export function bannerNotice(kind: "saved" | "toggled", row: DatedBanner, now: Date) {
  const status = bannerStatus(row, now), from = row.starts_at ? bannerDay(row.starts_at, now) : "";
  if (kind === "saved") return "Banner guardado. " + { active: "Ya se ve en la tienda.", scheduled: `Se va a ver desde ${from}.`, paused: "Está pausado.", ended: "Sus fechas ya pasaron." }[status];
  return { active: "Activado: ya se ve en la tienda.", scheduled: `Activado: se va a ver desde ${from}.`, paused: "Pausado: ya no se ve en la tienda.", ended: "Activado, pero sus fechas ya pasaron." }[status];
}

/** Next to «Guardar»: what saving does in the store. */
export function bannerEditingEffect(row: DatedBanner, now: Date) {
  const status = bannerStatus(row, now);
  return { active: "Se ve en la tienda apenas lo guardes", scheduled: `Se va a ver desde ${row.starts_at ? bannerDay(row.starts_at, now) : ""}`, paused: "Queda pausado: no se ve en la tienda", ended: "No se va a ver: la fecha de fin ya pasó" }[status];
}

/** The tag of a banner that is not showing today; none when it shows (that is the normal case). */
export function bannerStatusTag(row: DatedBanner, now: Date): { text: string; tone: "olive" | "warning" | "danger" } | null {
  const status = bannerStatus(row, now);
  if (status === "scheduled" && row.starts_at) return { text: `Desde ${bannerDay(row.starts_at, now)}`, tone: "olive" };
  if (status === "paused") return { text: "Pausado", tone: "warning" };
  return status === "ended" ? { text: "Vencido", tone: "danger" } : null;
}
