// «No sabe qué llevar»: the questions for each kind of product and which products answer them.
// Perfume affinity comes from the one engine in lib/catalog/perfume-recommendation.ts.
import {
  CATALOG_ATTRIBUTE_KEYS,
  getCatalogAttributeOptionLabel,
  getCatalogAttributeValues,
  MATE_COLOR_OPTIONS,
  MATE_MATERIAL_OPTIONS,
  MATE_TYPE_OPTIONS,
  MATE_USE_CASE_OPTIONS,
  MATERO_ACCESSORY_TYPE_OPTIONS,
  PERFUME_INTENSITY_OPTIONS,
  PERFUME_OCCASION_OPTIONS,
  PERFUME_OLFACTORY_FAMILY_OPTIONS,
  type CatalogAttributeKey,
  type CatalogAttributeOption,
} from "../catalog/attribute-config.ts";
import { MATERO_ACCESSORIES_CATEGORY, MATERO_SUBCATEGORIES } from "../catalog/matero-taxonomy.ts";
import { budgetScore, getPerfumeRecommendationTier, isDecantProduct, recommendPerfumes } from "../catalog/perfume-recommendation.ts";
import { capacityMl, chargerFacts, ELECTRONICS_CATEGORY, hasPrices, isCharger, optionsText, productTraits } from "./customer-reply.ts";
import { adminMoney } from "./money.ts";
import type { QuickCatalogProduct } from "./quick-catalog.ts";

export type GuideQuestion = {
  key: string;
  /** Noun used in «sin … cargado» and in the answered chip. */
  noun: string;
  title: string;
  ask: string;
  options: readonly CatalogAttributeOption[];
  multiple?: boolean;
  /** Options shown before «Más aromas». */
  visible?: number;
  /** A product that answers something else is not offered next to the ones that fit. */
  strict?: boolean;
  /** A product that answers something else is never shown: it would not work. */
  never?: boolean;
  /** Asked, and scored, only for this category. */
  only?: string;
};

type GuideKindConfig = { label: string; categories: readonly string[]; budgets: readonly number[]; questions: readonly GuideQuestion[]; refine?: readonly GuideQuestion[] };

const { gender, olfactoryFamily, occasion, intensity, mateType, useCase, material, color, materoAccessoryType } = CATALOG_ATTRIBUTE_KEYS;
const option = (value: string, label: string) => ({ value, label });
const GENDER: GuideQuestion = {
  key: gender, noun: "género", title: "¿Para quién es?", ask: "¿Es para hombre o para mujer?", strict: true,
  options: [option("masculino", "Hombre"), option("femenino", "Mujer"), option("unisex", "Unisex")],
};
const refine = (key: string, noun: string, options: readonly CatalogAttributeOption[], multiple = false): GuideQuestion => ({ key, noun, title: noun, ask: "", options, multiple });

export const GUIDE_KINDS = {
  perfume: {
    label: "Perfume", categories: ["perfumes"], budgets: [50_000, 80_000, 120_000],
    questions: [GENDER, { key: olfactoryFamily, noun: "aroma", title: "¿Qué aromas le gustan?", ask: "¿Te gustan más dulces, frescos o amaderados?", options: PERFUME_OLFACTORY_FAMILY_OPTIONS, multiple: true, visible: 6 }],
    refine: [refine(occasion, "Ocasión", PERFUME_OCCASION_OPTIONS, true), refine(intensity, "Intensidad", PERFUME_INTENSITY_OPTIONS)],
  },
  mate: {
    label: "Mate", categories: ["mates"], budgets: [20_000, 35_000, 60_000],
    questions: [
      { key: mateType, noun: "tipo", title: "¿Qué tipo de mate?", ask: "¿Lo preferís imperial, camionero o torpedo?", options: MATE_TYPE_OPTIONS },
      { key: useCase, noun: "uso", title: "¿Para qué lo quiere?", ask: "¿Es para usar todos los días o para regalar?", options: MATE_USE_CASE_OPTIONS },
    ],
    refine: [refine(material, "Material", MATE_MATERIAL_OPTIONS, true), refine(color, "Color", MATE_COLOR_OPTIONS)],
  },
  termo: {
    label: "Termo o vaso", categories: ["termos", "vasos-termicos"], budgets: [35_000, 70_000, 120_000],
    questions: [
      { key: "category", noun: "tipo", title: "¿Termo o vaso?", ask: "¿Buscás un termo o un vaso térmico?", strict: true, options: [option("termos", "Termo"), option("vasos-termicos", "Vaso térmico")] },
      { key: "size", noun: "tamaño", title: "¿De qué tamaño?", ask: "¿De un litro o más chico?", options: [option("grande", "1 litro o más"), option("chico", "Menos de 1 litro")] },
    ],
  },
  cargador: {
    label: "Cargador o cable", categories: [ELECTRONICS_CATEGORY], budgets: [15_000, 25_000, 50_000],
    questions: [
      { key: "connector", noun: "conector", title: "¿Qué teléfono tiene?", ask: "¿Qué teléfono tenés?", never: true, options: [option("cc", "iPhone 15 o más nuevo"), option("lightning", "iPhone 14 o anterior"), option("usb", "Otro con entrada USB-C")] },
      { key: "piece", noun: "pieza", title: "¿Qué necesita?", ask: "¿Necesitás el cargador completo, sólo el cable o sólo el cabezal?", strict: true, options: [option("completo", "Cargador completo"), option("cable", "Sólo el cable"), option("cabezal", "Sólo el cabezal"), option("bateria", "Batería portátil")] },
    ],
  },
  accesorio: {
    label: "Accesorio para el mate", categories: ["bombillas", MATERO_ACCESSORIES_CATEGORY], budgets: [10_000, 30_000, 50_000],
    questions: [{ key: "accessory", noun: "subcategoría", title: "¿Qué accesorio?", ask: "¿Qué accesorio buscás: bombilla, matera, yerbera?", strict: true, options: [option("bombillas", "Bombillas"), ...MATERO_ACCESSORY_TYPE_OPTIONS] }],
  },
  regalo: {
    label: "Un regalo", categories: ["perfumes", ...MATERO_SUBCATEGORIES.map(({ slug }) => slug), ELECTRONICS_CATEGORY], budgets: [30_000, 60_000, 100_000],
    questions: [
      { key: "drinksMate", noun: "si toma mate", title: "¿Toma mate?", ask: "¿La persona toma mate?", strict: true, options: [option("si", "Toma mate"), option("no", "No toma mate")] },
      { ...GENDER, only: "perfumes" },
    ],
  },
} as const satisfies Record<string, GuideKindConfig>;

export type GuideKind = keyof typeof GUIDE_KINDS;
export const kindConfig = (kind: GuideKind): GuideKindConfig => GUIDE_KINDS[kind];

/** `undefined` is not answered yet; an empty list, or a null budget, is «da lo mismo». */
export type GuideState = { kind: GuideKind | null; budget: number | null | undefined; answers: Readonly<Record<string, readonly string[]>> };
export const EMPTY_GUIDE: GuideState = { kind: null, budget: undefined, answers: {} };

export function guideQuestions({ kind, answers }: GuideState): readonly GuideQuestion[] {
  if (!kind) return [];
  return kindConfig(kind).questions.filter(question => !question.only || answers.drinksMate?.[0] !== "si");
}

/** Next unanswered step after `current`, or null when the options can be shown. */
export function nextGuideStep(state: GuideState, current: string): string | null {
  const steps = ["kind", "budget", ...guideQuestions(state).map(({ key }) => key)];
  const answered = (step: string) => step === "kind" ? state.kind !== null : step === "budget" ? state.budget !== undefined : step in state.answers;
  return steps.slice(steps.indexOf(current) + 1).find(step => !answered(step)) ?? null;
}

const optionLabel = (question: GuideQuestion, value: string) => question.options.find(item => item.value === value)?.label ?? value;

export function answeredSteps(state: GuideState): { step: string; text: string }[] {
  const done: { step: string; text: string }[] = [];
  if (state.kind) done.push({ step: "kind", text: kindConfig(state.kind).label });
  if (state.budget !== undefined) done.push({ step: "budget", text: state.budget === null ? "Sin tope" : `Hasta ${adminMoney(state.budget)}` });
  for (const question of guideQuestions(state)) {
    const values = state.answers[question.key];
    if (values) done.push({ step: question.key, text: values.length ? values.map(value => optionLabel(question, value)).join(", ") : `Da lo mismo: ${question.noun}` });
  }
  return done;
}

/** What is left to ask, written for the customer. */
export function questionsText(state: GuideState, current: string) {
  const budget = "¿Hasta cuánto querés gastar?";
  const lines = state.kind === null || current === "kind"
    ? ["¿Qué estás buscando: perfume, mate, termo, cargador, algo para el mate o un regalo?", budget]
    : [...(state.budget === undefined || current === "budget" ? [budget] : []),
      ...guideQuestions(state).filter(({ key }) => !(key in state.answers) || key === current).map(({ ask }) => ask)];
  return `¡Hola! Para recomendarte bien:\n- ${lines.join("\n- ")}`;
}

/** What the product answers to a question; null when it has no such data loaded. */
function productAnswers(product: QuickCatalogProduct, key: string): string[] | null {
  const category = product.category?.slug ?? "";
  switch (key) {
    case "category": return [category];
    case "size": { const ml = capacityMl(product); return ml === null ? null : [ml >= 1000 ? "grande" : "chico"]; }
    case "connector": { const { connector } = chargerFacts(product); return connector === "cc" ? ["cc", "usb"] : connector ? [connector] : null; }
    case "piece": { const { piece } = chargerFacts(product); return piece ? [piece] : null; }
    case "drinksMate": return [category === "perfumes" || category === ELECTRONICS_CATEGORY ? "no" : "si"];
    case "accessory": if (category === "bombillas") return [category]; break;
  }
  const values = getCatalogAttributeValues(product.attributes, (key === "accessory" ? materoAccessoryType : key) as CatalogAttributeKey);
  return values.length ? values : null;
}

type Criterion = { score: number; fits: string[]; misses: string[]; strict?: boolean; never?: boolean };
export type GuideMatch = { product: QuickCatalogProduct; percentage: number; fits: string[]; misses: string[]; strict: boolean };

const isGift = (product: QuickCatalogProduct) =>
  getCatalogAttributeValues(product.attributes, occasion).includes("regalo")
  || getCatalogAttributeValues(product.attributes, useCase).includes("para-regalar")
  || getCatalogAttributeValues(product.attributes, materoAccessoryType).includes("combos-materos");

/** Wording of one answered question, whoever scored it. */
function criterion(product: QuickCatalogProduct, question: GuideQuestion, wanted: readonly string[], actual: string[] | null, matched: readonly string[], score: number): Criterion {
  if (!actual?.length) return { score: 0, fits: [], misses: [`sin ${question.noun.toLowerCase()} cargado`] };
  if (score > 0) return { score, misses: [], fits: question.key === "connector" ? productTraits(product) : question.key === "drinksMate" ? [product.category?.name ?? ""] : matched.map(value => question.key === gender ? getCatalogAttributeOptionLabel(gender, value) : optionLabel(question, value)) };
  const miss = question.key === gender ? `es ${getCatalogAttributeOptionLabel(gender, actual[0]).toLowerCase()}`
    : question.key === "drinksMate" ? `es de ${(product.category?.name ?? "").toLowerCase()}`
    : `${question.key === occasion ? "no es para" : "no es"} ${wanted.map(value => optionLabel(question, value).toLowerCase()).join(" ni ")}`;
  return { score: 0, fits: [], misses: [miss], strict: question.strict, never: question.never };
}

function perfumeScores(product: QuickCatalogProduct, state: GuideState) {
  const { answers } = state;
  const [result] = recommendPerfumes([product], {
    gender: answers[gender]?.[0], olfactoryFamilies: [...answers[olfactoryFamily] ?? []], occasions: [...answers[occasion] ?? []], intensity: answers[intensity]?.[0],
    minMatchPercentage: 0,
  });
  const matches = result?.matches ?? {};
  return new Map<string, { actual: string[]; matched: string[]; score: number } | null>([
    [gender, matches.gender ? { actual: matches.gender.actual ? [matches.gender.actual] : [], matched: matches.gender.actual ? [matches.gender.actual] : [], score: matches.gender.score } : null],
    [intensity, matches.intensity ? { actual: matches.intensity.actual ? [matches.intensity.actual] : [], matched: matches.intensity.actual ? [matches.intensity.actual] : [], score: matches.intensity.score } : null],
    [olfactoryFamily, matches.olfactoryFamily ? { ...matches.olfactoryFamily, matched: matches.olfactoryFamily.matchedValues } : null],
    [occasion, matches.occasion ? { ...matches.occasion, matched: matches.occasion.matchedValues } : null],
  ]);
}

/** Null when the product would not work for this customer (another phone connector). */
export function scoreProduct(product: QuickCatalogProduct, state: GuideState): GuideMatch | null {
  if (!state.kind) return null;
  const config = kindConfig(state.kind), category = product.category?.slug ?? "";
  const criteria: Criterion[] = [];
  if (state.kind === "regalo") criteria.push(isGift(product) ? { score: 1, fits: ["Para regalar"], misses: [] } : { score: 0.5, fits: [], misses: ["no está marcado para regalar"] });
  const perfume = category === "perfumes" ? perfumeScores(product, state) : null;
  for (const question of [...guideQuestions(state), ...config.refine ?? []]) {
    const wanted = state.answers[question.key];
    if (!wanted?.length || (question.only && question.only !== category)) continue;
    const scored = perfume?.get(question.key);
    if (scored) { criteria.push(criterion(product, question, wanted, scored.actual, scored.matched, scored.score)); continue; }
    // A charger head takes any USB-C cable: it has no connector to check.
    if (question.key === "connector" && chargerFacts(product).piece === "cabezal") continue;
    const actual = productAnswers(product, question.key);
    const matched = wanted.filter(value => actual?.includes(value));
    criteria.push(criterion(product, question, wanted, actual, matched, matched.length / wanted.length));
  }
  if (state.budget) {
    const cash = Number(product.transfer_price);
    criteria.push({ score: budgetScore(cash, state.budget), fits: [], misses: cash > state.budget ? [`se pasa ${adminMoney(cash - state.budget)}`] : [] });
  }
  if (criteria.some(item => item.never)) return null;
  return {
    product,
    percentage: criteria.length ? criteria.reduce((total, item) => total + item.score, 0) / criteria.length * 100 : 100,
    fits: [...new Set(criteria.flatMap(item => item.fits).filter(Boolean))],
    misses: criteria.flatMap(item => item.misses),
    strict: criteria.some(item => item.strict),
  };
}

/** Gifts: one of each category in turn, so the first five are not all perfumes. */
function alternateCategories(matches: GuideMatch[]) {
  const queues = [...new Set(matches.map(match => match.product.category?.slug))].map(slug => matches.filter(match => match.product.category?.slug === slug));
  return Array.from({ length: Math.max(0, ...queues.map(queue => queue.length)) }, (_, turn) => queues.flatMap(queue => queue[turn] ?? [])).flat();
}

export type GuideResult = { exact: GuideMatch[]; partial: GuideMatch[]; closest: GuideMatch[]; unavailable: GuideMatch[]; decants: GuideMatch[]; hidden: number };

export function recommendProducts(products: readonly QuickCatalogProduct[], state: GuideState, showAll = false): GuideResult {
  const categories = state.kind ? kindConfig(state.kind).categories : [];
  const ranked = products
    .filter(product => product.status === "active" && hasPrices(product) && categories.includes(product.category?.slug ?? "") && (state.kind !== "cargador" || isCharger(product)))
    .flatMap(product => scoreProduct(product, state) ?? [])
    .sort((a, b) => b.percentage - a.percentage || Number(b.product.stock > 0) - Number(a.product.stock > 0)
      || Number(a.product.transfer_price) - Number(b.product.transfer_price) || a.product.name.localeCompare(b.product.name, "es"));
  const tier = (match: GuideMatch) => getPerfumeRecommendationTier(match.percentage);
  const isDecant = (match: GuideMatch) => isDecantProduct(match.product);
  const full = ranked.filter(match => !isDecant(match));
  const inStock = full.filter(match => match.product.stock > 0);
  const fitting = inStock.filter(match => !match.strict);
  const matching = fitting.filter(match => tier(match) === "primary" && !match.misses.length);
  const exact = state.kind === "regalo" ? alternateCategories(matching) : matching;
  const partial = fitting.filter(match => !matching.includes(match) && tier(match) !== "hidden");
  const cut = (list: GuideMatch[], limit: number) => showAll ? list : list.slice(0, limit);
  const shown = { exact: cut(exact, 5), partial: cut(partial, 3) };
  return {
    ...shown,
    closest: exact.length + partial.length ? [] : inStock.slice(0, 3),
    unavailable: full.filter(match => match.product.stock <= 0 && !match.strict && !match.misses.length).slice(0, 3),
    decants: ranked.filter(match => isDecant(match) && tier(match) !== "hidden").slice(0, 3),
    hidden: exact.length + partial.length - shown.exact.length - shown.partial.length,
  };
}

/** Options that can go in the answer, in the order they are shown. */
export const offerable = (result: GuideResult) => [...result.exact, ...result.partial, ...result.closest];

/** Included unless the owner changes it: up to three that fit. */
export const suggestedIds = (result: GuideResult) =>
  (result.exact.length ? result.exact : offerable(result).filter(match => !match.strict)).slice(0, 3).map(match => match.product.id);

export function replyText(result: GuideResult, ids: readonly string[]) {
  const products = offerable(result).map(match => match.product).filter(product => ids.includes(product.id));
  if (!products.length) return "";
  return optionsText(products, !result.exact.length ? "¡Hola! Justo eso no tengo ahora. Lo más parecido:" : products.length > 1 ? "¡Hola! Te paso estas opciones:" : "¡Hola! Te paso esta opción:");
}
