import { getPerfumeHighlights } from "@/components/product-information";
import type { PerfumeNoteChip } from "@/components/perfume-note-chips";
import { getProductCommercialInformation } from "@/lib/products/commercial-information";
import type { PublicProduct } from "@/services/products";

/** Product of a storefront card; `cardNotes` are the perfume note chips, computed on the server. */
export type CardProduct = PublicProduct & { cardNotes?: readonly PerfumeNoteChip[] };

type NotesInput = Parameters<typeof getProductCommercialInformation>[0];

/** Perfume cards show their note chips wherever they appear (owner decisions 01/12 and 03/12/2026). */
export function perfumeCardNotes(product: NotesInput): readonly PerfumeNoteChip[] {
  return product.category === "perfumes" ? getPerfumeHighlights(getProductCommercialInformation(product)).notes : [];
}

/** Brand and every note of a perfume (not only the chips of its card), for the catalog filters. */
export function perfumeTraits(product: NotesInput): { brand?: string; noteNames: readonly string[] } {
  const { brand, noteNames } = getPerfumeHighlights(getProductCommercialInformation(product));
  return { brand, noteNames };
}

export function withPerfumeCardNotes<T extends PublicProduct>(products: readonly T[]): (T & CardProduct)[] {
  return products.map(product => product.category === "perfumes" ? { ...product, cardNotes: perfumeCardNotes(product) } : product);
}
