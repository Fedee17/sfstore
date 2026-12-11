// Single source of truth for the subcategories of the public «Mates» section (CAT-03, 26/11).
// Read by public-product-visibility (section), related-products (cross-sell) and mate-filters (storefront menu).
// To add a subcategory inside an existing kind, add one entry here; no other module changes.
import type { MateroAccessoryType } from "./attribute-config.ts";

/** Cross-sell kinds, in order of usefulness next to the product on screen. */
export const MATERO_KIND_ORDER = ["mates", "bombillas", "termos", "materas", "yerba", "otros", "regalos"] as const;
export type MateroKind = (typeof MATERO_KIND_ORDER)[number];

type MateroSubcategory = {
  slug: string;
  kind: MateroKind;
  /** Entry of the Mates menu; subcategories without it are public but not listed there. */
  menu?: { label: string; hrefValue: string };
};

/** Database category holding every matero accessory; its «Subcategoría» is a product attribute (owner decision 01/12). */
export const MATERO_ACCESSORIES_CATEGORY = "accesorios-materos";

/** Order: Mates menu order, and within a kind, the preference order of its subcategories in the cross-sell. */
export const MATERO_SUBCATEGORIES: readonly MateroSubcategory[] = [
  { slug: "mates", kind: "mates", menu: { label: "Mates", hrefValue: "mates" } },
  { slug: "termos", kind: "termos", menu: { label: "Termos", hrefValue: "termos" } },
  { slug: "vasos-termicos", kind: "termos" },
  { slug: "bombillas", kind: "bombillas", menu: { label: "Bombillas", hrefValue: "bombillas" } },
  { slug: MATERO_ACCESSORIES_CATEGORY, kind: "otros", menu: { label: "Accesorios materos", hrefValue: MATERO_ACCESSORIES_CATEGORY } },
];

/** Cross-sell kind of each «Subcategoría» of Accesorios materos; one without a subcategory stays in «otros». */
export const MATERO_ACCESSORY_KINDS: Record<MateroAccessoryType, MateroKind> = {
  bombillones: "bombillas",
  materas: "materas",
  yerbas: "yerba",
  "latas-de-yerba": "yerba",
  "dispenser-de-yerba": "yerba",
  despolvilladores: "otros",
  "porta-mate": "otros",
  "combos-materos": "regalos",
};

const bySlug = new Map(MATERO_SUBCATEGORIES.map(entry => [entry.slug, entry]));

export const isMateroSubcategory = (slug: string | null | undefined) => Boolean(slug && bySlug.has(slug));
export const materoKind = (slug: string | null | undefined): MateroKind | undefined => (slug ? bySlug.get(slug)?.kind : undefined);

/**
 * Mates menu entry that lists a subcategory: its own, or else the first entry of its kind (owner decision 10/12/2026:
 * vasos térmicos are listed under «Termos»). Unknown slugs are returned as they are.
 */
export function materoMenuSlug(slug: string | null | undefined) {
  const entry = slug ? bySlug.get(slug) : undefined;
  if (!entry || entry.menu) return slug ?? undefined;
  return MATERO_SUBCATEGORIES.find((candidate) => candidate.menu && candidate.kind === entry.kind)?.slug ?? slug;
}
