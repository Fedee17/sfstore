export type CatalogAttribute = {
  name: string;
  value: string;
};

export type CatalogAttributeOption = {
  label: string;
  value: string;
};

export type CatalogAttributeField = {
  key: CatalogAttributeKey;
  label: string;
  multiple: boolean;
  input: "checkboxes" | "select" | "boolean";
  options: readonly CatalogAttributeOption[];
};

export const CATALOG_ATTRIBUTE_KEYS = {
  commercialCategory: "commercial_category",
  olfactoryFamily: "olfactory_family",
  intensity: "intensity",
  occasion: "occasion",
  gender: "gender",
  // Legacy parser token only. Decants are standalone products and this key is not a managed field.
  decantAvailable: "decant_available",
  mateType: "mate_type",
  material: "material",
  color: "color",
  useCase: "use_case",
  // Perfume volume. Stored as "contenido", a name the public attribute boundary already exposes.
  volume: "contenido",
  // «Subcategoría» of Accesorios Materos (owner decision 01/12). Public after 202612010001_matero_accessory_subcategory.
  materoAccessoryType: "matero_accessory_type",
} as const;

export type CatalogAttributeKey =
  (typeof CATALOG_ATTRIBUTE_KEYS)[keyof typeof CATALOG_ATTRIBUTE_KEYS];

const option = (value: string, label: string): CatalogAttributeOption => ({
  value,
  label,
});

export const PERFUME_COMMERCIAL_CATEGORY_OPTIONS = [
  option("arabe", "Árabe"),
  option("disenador", "Diseñador"),
  option("nicho", "Nicho"),
  option("inspirado", "Inspirado"),
  option("otro", "Otro"),
] as const;

export const PERFUME_OLFACTORY_FAMILY_OPTIONS = [
  option("dulce", "Dulce"),
  option("fresco", "Fresco"),
  option("frutal", "Frutal"),
  option("citrico", "Cítrico"),
  option("amaderado", "Amaderado"),
  option("especiado", "Especiado"),
  option("ambarado", "Ambarado"),
  option("floral", "Floral"),
  option("aromatico", "Aromático"),
  option("acuatico", "Acuático"),
  option("gourmand", "Gourmand"),
  option("cuero", "Cuero"),
] as const;

export const PERFUME_INTENSITY_OPTIONS = [
  option("suave", "Suave"),
  option("media", "Media"),
  option("intensa", "Intensa"),
] as const;

export const PERFUME_OCCASION_OPTIONS = [
  option("diario", "Diario"),
  option("trabajo", "Trabajo"),
  option("salida", "Salida"),
  option("cita", "Cita"),
  option("noche", "Noche"),
  option("evento", "Evento"),
  option("regalo", "Regalo"),
] as const;

export const PERFUME_GENDER_OPTIONS = [
  option("masculino", "Masculino"),
  option("femenino", "Femenino"),
  option("unisex", "Unisex"),
] as const;

export const MATE_TYPE_OPTIONS = [
  option("imperial", "Imperial"),
  option("camionero", "Camionero"),
  option("torpedo", "Torpedo"),
  option("criollo", "Criollo"),
  option("algarrobo", "Algarrobo"),
] as const;

export const MATE_MATERIAL_OPTIONS = [
  option("cuero", "Cuero"),
  option("calabaza", "Calabaza"),
  option("algarrobo", "Algarrobo"),
  option("madera", "Madera"),
  option("acero", "Acero"),
  option("alpaca", "Alpaca"),
] as const;

export const MATE_COLOR_OPTIONS = [
  option("negro", "Negro"),
  option("borravino", "Borravino"),
  option("suela", "Suela"),
  option("marron", "Marrón"),
  option("animal-print", "Animal print"),
  option("natural", "Natural"),
] as const;

export const MATE_USE_CASE_OPTIONS = [
  option("uso-diario", "Uso diario"),
  option("para-regalar", "Para regalar"),
  option("premium", "Premium"),
] as const;

// Bottle or decant volume as sold. Only what the product's presentation confirms: never inferred from its name.
export const PERFUME_VOLUME_OPTIONS = [
  2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 50, 55, 60, 65, 75, 80, 85, 90, 100, 105, 110, 115, 120, 125, 150, 200, 250,
].map((ml) => option(`${ml}-ml`, `${ml} ml`));

export const PERFUME_ATTRIBUTE_FIELDS: readonly CatalogAttributeField[] = [
  {
    key: CATALOG_ATTRIBUTE_KEYS.commercialCategory,
    label: "Categoría comercial",
    multiple: false,
    input: "select",
    options: PERFUME_COMMERCIAL_CATEGORY_OPTIONS,
  },
  {
    key: CATALOG_ATTRIBUTE_KEYS.olfactoryFamily,
    label: "Familia / estilo olfativo",
    multiple: true,
    input: "checkboxes",
    options: PERFUME_OLFACTORY_FAMILY_OPTIONS,
  },
  {
    key: CATALOG_ATTRIBUTE_KEYS.intensity,
    label: "Intensidad",
    multiple: false,
    input: "select",
    options: PERFUME_INTENSITY_OPTIONS,
  },
  {
    key: CATALOG_ATTRIBUTE_KEYS.occasion,
    label: "Ocasión",
    multiple: true,
    input: "checkboxes",
    options: PERFUME_OCCASION_OPTIONS,
  },
  {
    key: CATALOG_ATTRIBUTE_KEYS.gender,
    label: "Género",
    multiple: false,
    input: "select",
    options: PERFUME_GENDER_OPTIONS,
  },
  {
    key: CATALOG_ATTRIBUTE_KEYS.volume,
    label: "Contenido",
    multiple: false,
    input: "select",
    options: PERFUME_VOLUME_OPTIONS,
  },
];

export const MATE_ATTRIBUTE_FIELDS: readonly CatalogAttributeField[] = [
  {
    key: CATALOG_ATTRIBUTE_KEYS.mateType,
    label: "Tipo de mate",
    multiple: false,
    input: "select",
    options: MATE_TYPE_OPTIONS,
  },
  {
    key: CATALOG_ATTRIBUTE_KEYS.material,
    label: "Material",
    multiple: true,
    input: "checkboxes",
    options: MATE_MATERIAL_OPTIONS,
  },
  {
    key: CATALOG_ATTRIBUTE_KEYS.color,
    label: "Color",
    multiple: false,
    input: "select",
    options: MATE_COLOR_OPTIONS,
  },
  {
    key: CATALOG_ATTRIBUTE_KEYS.useCase,
    label: "Uso",
    multiple: true,
    input: "checkboxes",
    options: MATE_USE_CASE_OPTIONS,
  },
];

// Owner decision 01/12: subcategories inside Accesorios Materos, in the order of the public «Subcategoría» filter.
// Values are stable: they are stored on products and allowed by the atomic save (202612010001).
export const MATERO_ACCESSORY_TYPE_OPTIONS = [
  { value: "bombillones", label: "Bombillones" },
  { value: "materas", label: "Materas" },
  { value: "yerbas", label: "Yerbas" },
  { value: "latas-de-yerba", label: "Latas de yerba" },
  { value: "dispenser-de-yerba", label: "Dispenser de yerba" },
  { value: "despolvilladores", label: "Despolvilladores" },
  { value: "porta-mate", label: "Porta mate" },
  { value: "combos-materos", label: "Combos materos" },
] as const;
export type MateroAccessoryType = (typeof MATERO_ACCESSORY_TYPE_OPTIONS)[number]["value"];

export const MATERO_ACCESSORY_ATTRIBUTE_FIELDS: readonly CatalogAttributeField[] = [
  {
    key: CATALOG_ATTRIBUTE_KEYS.materoAccessoryType,
    label: "Subcategoría",
    multiple: false,
    input: "select",
    options: MATERO_ACCESSORY_TYPE_OPTIONS,
  },
];

export const MANAGED_CATALOG_ATTRIBUTE_KEYS = [
  ...PERFUME_ATTRIBUTE_FIELDS.map((field) => field.key),
  ...MATE_ATTRIBUTE_FIELDS.map((field) => field.key),
  ...MATERO_ACCESSORY_ATTRIBUTE_FIELDS.map((field) => field.key),
] as const;

export const LEGACY_COMMERCIAL_CATEGORY_NAME = "Categoría comercial";

const ATTRIBUTE_NAME_ALIASES: Record<CatalogAttributeKey, readonly string[]> = {
  [CATALOG_ATTRIBUTE_KEYS.commercialCategory]: [
    CATALOG_ATTRIBUTE_KEYS.commercialCategory,
    LEGACY_COMMERCIAL_CATEGORY_NAME,
  ],
  [CATALOG_ATTRIBUTE_KEYS.olfactoryFamily]: [
    CATALOG_ATTRIBUTE_KEYS.olfactoryFamily,
    "Familia olfativa",
    "Familia / estilo olfativo",
  ],
  [CATALOG_ATTRIBUTE_KEYS.intensity]: [
    CATALOG_ATTRIBUTE_KEYS.intensity,
    "Intensidad",
  ],
  [CATALOG_ATTRIBUTE_KEYS.occasion]: [
    CATALOG_ATTRIBUTE_KEYS.occasion,
    "Ocasión",
    "Momento",
    "Momento de uso",
  ],
  [CATALOG_ATTRIBUTE_KEYS.gender]: [
    CATALOG_ATTRIBUTE_KEYS.gender,
    "Género",
    "Genero",
  ],
  [CATALOG_ATTRIBUTE_KEYS.decantAvailable]: [
    CATALOG_ATTRIBUTE_KEYS.decantAvailable,
  ],
  [CATALOG_ATTRIBUTE_KEYS.mateType]: [
    CATALOG_ATTRIBUTE_KEYS.mateType,
    "Tipo de mate",
  ],
  [CATALOG_ATTRIBUTE_KEYS.material]: [
    CATALOG_ATTRIBUTE_KEYS.material,
    "Material",
  ],
  [CATALOG_ATTRIBUTE_KEYS.color]: [CATALOG_ATTRIBUTE_KEYS.color, "Color"],
  [CATALOG_ATTRIBUTE_KEYS.useCase]: [
    CATALOG_ATTRIBUTE_KEYS.useCase,
    "Uso",
  ],
  [CATALOG_ATTRIBUTE_KEYS.volume]: [
    CATALOG_ATTRIBUTE_KEYS.volume,
    "Contenido",
    "Volumen",
    "Capacidad",
  ],
  [CATALOG_ATTRIBUTE_KEYS.materoAccessoryType]: [
    CATALOG_ATTRIBUTE_KEYS.materoAccessoryType,
  ],
};

const legacyCommercialCategoryValues = new Map(
  PERFUME_COMMERCIAL_CATEGORY_OPTIONS.map((item) => [
    normalizeCatalogAttributeValue(item.label),
    item.value,
  ]),
);

export function getCatalogAttributeInputName(key: CatalogAttributeKey) {
  return `catalog_attribute_${key}`;
}

/** Sent by the editor next to a field it renders, so a save without the field (an older build) never clears it. */
export function getCatalogAttributeFieldMarker(key: CatalogAttributeKey) {
  return `catalog_attribute_${key}_field`;
}

export function normalizeCatalogAttributeValue(value: string) {
  return value
    // "100ml", "100 ML" and "100 ml" are one volume value.
    .replace(/(\d)\s*ml\b/giu, "$1 ml")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getCatalogAttributeNameAliases(key: CatalogAttributeKey) {
  return ATTRIBUTE_NAME_ALIASES[key];
}

export function getCatalogAttributeValues(
  attributes: CatalogAttribute[] | null | undefined,
  key: CatalogAttributeKey,
) {
  const acceptedNames = new Set(
    getCatalogAttributeNameAliases(key).map(normalizeCatalogAttributeValue),
  );
  let rows = (attributes ?? []).filter((attribute) =>
    acceptedNames.has(normalizeCatalogAttributeValue(attribute.name)),
  );
  if (key === CATALOG_ATTRIBUTE_KEYS.volume) {
    // The managed row is the source of truth; legacy rows only count without it, and only when they agree.
    const managed = rows.filter((attribute) => attribute.name === key);
    if (managed.length) rows = managed;
    if (new Set(rows.map((attribute) => normalizeCatalogAttributeValue(attribute.value))).size > 1) return [];
  }
  const values = rows
    .map((attribute) => normalizeCatalogAttributeValue(attribute.value))
    .map((value) =>
      key === CATALOG_ATTRIBUTE_KEYS.commercialCategory
        ? legacyCommercialCategoryValues.get(value) ?? value
        : value,
    );

  return [...new Set(values)];
}

export function getCatalogAttributeField(key: CatalogAttributeKey) {
  return [...PERFUME_ATTRIBUTE_FIELDS, ...MATE_ATTRIBUTE_FIELDS, ...MATERO_ACCESSORY_ATTRIBUTE_FIELDS].find(
    (field) => field.key === key,
  );
}

export function getCatalogAttributeOptionLabel(
  key: CatalogAttributeKey,
  value: string,
) {
  const normalizedValue = normalizeCatalogAttributeValue(value);
  return (
    getCatalogAttributeField(key)?.options.find(
      (option) => option.value === normalizedValue,
    )?.label ?? value
  );
}

export function productHasCatalogAttribute(
  attributes: CatalogAttribute[] | null | undefined,
  key: CatalogAttributeKey,
  value: string,
) {
  return getCatalogAttributeValues(attributes, key).includes(
    normalizeCatalogAttributeValue(value),
  );
}

export function getAttributeFieldsForCategory(categorySlug: string) {
  if (categorySlug === "perfumes") {
    return PERFUME_ATTRIBUTE_FIELDS;
  }

  if (categorySlug === "mates") {
    return MATE_ATTRIBUTE_FIELDS;
  }

  if (categorySlug === "accesorios-materos") {
    return MATERO_ACCESSORY_ATTRIBUTE_FIELDS;
  }

  return [];
}

export function getAllowedValuesForField(field: CatalogAttributeField) {
  return new Set(field.options.map((item) => item.value));
}
