// Product colors drawn as circles on the product page (owner request 09/12/2026). These hex values describe the
// products themselves, not the store theme. An unknown color returns null: it is never guessed.
const COLORS: Record<string, string> = {
  blanco: "#F6F6F3", blanca: "#F6F6F3",
  marfil: "#EAE4D6", crema: "#EAE4D6", beige: "#D9C7A7",
  negro: "#222222", negra: "#222222",
  gris: "#9C9C97",
  verde: "#4E6B2E", "verde oliva": "#4E6B2E",
  morado: "#5E3F7D", violeta: "#5E3F7D", lila: "#B49AD0",
  rosa: "#E59AB0", "rosa claro": "#F2C6D0",
  rojo: "#B3261E", bordo: "#6D1A24",
  azul: "#1F3F73", celeste: "#8EC3E6",
  amarillo: "#F2C230", naranja: "#E57A1F",
  marron: "#6B4A2E", cromado: "#C9CCD1", plateado: "#C9CCD1", dorado: "#C9A646",
};

export type ColorSwatch = { body: string; cap: string | null };

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** «Verde» → one color; «Blanco / tapa gris» → body and cap colors. */
export function colorSwatch(value: string): ColorSwatch | null {
  const [bodyName, capName, ...rest] = value.split("/").map(normalize);
  if (rest.length) return null;
  const body = COLORS[bodyName];
  if (!body) return null;
  if (capName === undefined) return { body, cap: null };
  const cap = COLORS[capName.replace(/^tapa /, "")];
  return cap ? { body, cap } : null;
}

/** Swatches for every value, or null when any value is unknown (the option then stays in words). */
export function colorSwatches(values: readonly string[]) {
  const swatches = new Map<string, ColorSwatch>();
  for (const value of values) {
    const swatch = colorSwatch(value);
    if (!swatch) return null;
    swatches.set(value, swatch);
  }
  return swatches;
}

type WithOptions = { stock: number; variantOptions?: Record<string, string> | null };

/** The family's only choice is its color. */
export const isColorChoice = (dimensions: readonly string[]) => dimensions.length === 1 && dimensions[0].toLowerCase() === "color";

/** Colors of a family that can be bought now, for its card; null when it offers something else. */
export function availableColors(variants: readonly WithOptions[] | null | undefined) {
  const dimensions = [...new Set((variants ?? []).flatMap(variant => Object.keys(variant.variantOptions ?? {})))];
  if (!isColorChoice(dimensions)) return null;
  const names = [...new Set((variants ?? []).filter(variant => variant.stock > 0).map(variant => variant.variantOptions?.[dimensions[0]]).filter((name): name is string => !!name))].sort();
  return names.length ? { names, swatches: colorSwatches(names) } : null;
}

/** Cap on top, body below, like the product stands. */
export function swatchBackground({ body, cap }: ColorSwatch) {
  return cap ? `linear-gradient(to bottom, ${cap} 0 40%, ${body} 40% 100%)` : body;
}
