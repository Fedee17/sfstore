"use server";

import { assertUploadFormData } from "@/lib/uploads/limits";
import { revalidateAfterWrite, revalidateProducts } from "@/lib/catalog/public-catalog-revalidation";
import { redirect } from "next/navigation";
import { requireAdminActionSession } from "@/lib/admin-session";
import {
  CATALOG_ATTRIBUTE_KEYS,
  getAllowedValuesForField,
  getAttributeFieldsForCategory,
  getCatalogAttributeFieldMarker,
  getCatalogAttributeInputName,
} from "@/lib/catalog/attribute-config";
import { PRODUCT_ATTRIBUTE_NAMES } from "@/lib/product-taxonomy";
import {
  CARD_FEATURE_ATTRIBUTE,
  CARD_FEATURE_INPUT,
  CARD_FEATURE_MARKER,
  parseCardFeatures,
} from "@/lib/catalog/mate-card-features";
import { isMateroSubcategory } from "@/lib/catalog/matero-taxonomy";
import {
  applyAutoDescriptionFallbacks,
  getAutoDescriptions,
  type ProductCategoryInfo,
} from "@/lib/products/auto-descriptions";
import { slugifyProductValue } from "@/lib/products/slug";
import { isSupersededYaraRosa } from "@/lib/products/yara-rosa-consolidation";
import {
  MAX_PRODUCT_IMAGE_UPLOAD_BYTES,
  PRODUCT_IMAGE_OUTPUT_MIME_TYPES,
  detectProductImageOutputMimeType,
} from "@/lib/products/product-image-files";
import {
  createSupabaseProductImageDeleteGateway,
  deleteProductImageWithCompensation,
} from "@/lib/products/product-image-deletion";
import {
  PRODUCT_STATUSES,
  assertProductStatusTransition,
  type ProductStatus,
} from "@/lib/products/admin-product-policy";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { adjustInventoryStock } from "@/services/inventory";
import { createProductSaveService, fingerprintProductSubmission } from "@/services/product-save";
import { galleryConnector, componentGalleryPath } from "@/lib/products/component-gallery";
import { ProductSaveError } from "@/lib/products/atomic-save";
import { parseAdminMoneyCents } from "@/lib/products/admin-price-calculation";
import { cashPriceFromCost, listPriceFromCash } from "@/lib/products/commercial-pricing";
import { parseUsdDecimal } from "@/lib/usd-pricing";
import { planQuickEdit } from "@/lib/products/quick-edit";
import { getEffectiveCashPrice } from "@/lib/web-transfer-pricing";

type PersistedProductState = {
  id: string;
  status: ProductStatus;
  updatedAt: string;
  slug: string;
  categoryId: string;
};

export type ProductFormActionState = {
  status: "idle" | "success" | "error";
  message: string;
  productId?: string;
  submissionId?: string;
  persistedProduct?: PersistedProductState;
  version?: string;
  retryMode?: "retry" | "new" | "reload";
};

export type ProductImageActionState = {
  status: "idle" | "success" | "error";
  message: string;
  submissionId?: string;
};

function productFormErrorState(error: unknown): ProductFormActionState {
  return {
    status: "error",
    retryMode: error instanceof ProductSaveError ? error.retryMode : "new",
    message:
      error instanceof Error
        ? error.message
        : "No se pudieron guardar los cambios del producto.",
  };
}

// Redirects after list/editor actions stay inside the products admin; anything else falls back to the list.
function safeProductsReturn(value: FormDataEntryValue | null) {
  const path = String(value ?? "");
  return /^\/admin\/productos(?:[/?#]|$)/.test(path) && !path.includes("\\") ? path : "/admin/productos";
}

function parseMoney(value: FormDataEntryValue | null, fieldName: string) {
  try { return Number(parseAdminMoneyCents(String(value ?? "").trim() || "0")) / 100; }
  catch { throw new Error(fieldName + ": ingresá un importe no negativo con hasta dos decimales."); }
}

function parseOptionalMoney(value: FormDataEntryValue | null, fieldName: string) {
  return String(value ?? "").trim() ? parseMoney(value, fieldName) : null;
}

function parseStock(value: FormDataEntryValue | null) {
  const normalized = String(value ?? "").trim();
  const number = Number(normalized);

  if (!normalized || !Number.isInteger(number) || number < 0) {
    throw new Error("Stock debe ser un número entero mayor o igual a 0.");
  }

  return number;
}

// «% de ganancia»: empty clears it; only an editor that renders the field sends it.
function parseMarkup(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const markup = parseUsdDecimal(text, 0, 10000);
  if (markup === null) throw new Error("Ingresá un % de ganancia entre 0 y 10.000, con hasta dos decimales.");
  return markup;
}

function readProductForm(formData: FormData) {
  const productId = String(formData.get("productId") ?? "");
  const categoryId = String(formData.get("categoryId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const slugInput = String(formData.get("slug") ?? "").trim();
  const slug = slugifyProductValue(slugInput || name);
  const shortDescription = String(formData.get("shortDescription") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const sku = String(formData.get("sku") ?? "").trim();
  const status = String(formData.get("status") ?? "draft");

  if (!categoryId) {
    throw new Error("Categoría es requerida.");
  }

  if (!name) {
    throw new Error("Nombre es requerido.");
  }

  if (!slug) {
    throw new Error("Slug es requerido.");
  }

  if (!PRODUCT_STATUSES.includes(status as (typeof PRODUCT_STATUSES)[number])) {
    throw new Error("Estado de producto inválido.");
  }

  return {
    productId,
    product: {
      category_id: categoryId,
      name,
      slug,
      short_description: shortDescription,
      description: description || null,
      price: parseMoney(formData.get("price"), "Precio"),
      transfer_price: parseOptionalMoney(
        formData.get("transferPrice"),
        "Precio especial transferencia/efectivo",
      ),
      compare_at_price: parseOptionalMoney(
        formData.get("compareAtPrice"),
        "Precio comparativo",
      ),
      cost: parseOptionalMoney(formData.get("cost"), "Costo"),
      ...(formData.has("markupPercent") ? { markup_percent: parseMarkup(formData.get("markupPercent")) } : {}),
      sku: sku || null,
      featured: formData.get("featured") === "on",
      status: status as ProductStatus,
    },
    brand: String(formData.get("brand") ?? "").trim(),
    type: String(formData.get("type") ?? "").trim(),
  };
}

async function getProductCategoryInfo(
  categoryId: string,
): Promise<ProductCategoryInfo | null> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("categories")
    .select("name, slug")
    .eq("id", categoryId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as ProductCategoryInfo | null;
}

async function applyDescriptionFallbacks(
  payload: ReturnType<typeof readProductForm>,
) {
  const category = await getProductCategoryInfo(payload.product.category_id);
  const autoDescriptions = getAutoDescriptions({
    name: payload.product.name,
    category,
    brand: payload.brand,
    type: payload.type,
    price: payload.product.price,
    transferPrice: payload.product.transfer_price,
  });

  // La autodescripcion se usa solo como fallback; el admin siempre puede editarla manualmente.
  return applyAutoDescriptionFallbacks(payload.product, autoDescriptions);
}

function buildProductAttributes(
  attributes: { brand: string; type: string },
  categorySlug: string,
  formData: FormData,
) {
  const rows: { name: string; value: string; sort_order: number }[] = [];
  if (attributes.brand) rows.push({ name: PRODUCT_ATTRIBUTE_NAMES.brand, value: attributes.brand, sort_order: 10 });
  if (attributes.type) rows.push({ name: PRODUCT_ATTRIBUTE_NAMES.type, value: attributes.type, sort_order: 20 });
  for (const [fieldIndex, field] of getAttributeFieldsForCategory(categorySlug).entries()) {
    const inputName = getCatalogAttributeInputName(field.key);
    const values = [...new Set(formData.getAll(inputName).map((value) => String(value).trim()).filter(Boolean))];
    if (!field.multiple && values.length > 1) throw new Error(`El atributo ${field.label} admite un solo valor.`);
    const allowed = getAllowedValuesForField(field);
    if (values.some((value) => !allowed.has(value))) throw new Error(`Valor invalido para ${field.label}.`);
    values.forEach((value, index) => rows.push({ name: field.key, value, sort_order: 100 + fieldIndex * 10 + index }));
  }
  return rows;
}

function getProductImageFiles(formData: FormData) {
  assertUploadFormData(formData);
  const files = [
    ...formData.getAll("productImages"),
    formData.get("primaryImage"),
  ];

  return files.filter((file): file is File => {
    if (!(file instanceof File) || file.size === 0) {
      return false;
    }

    if (
      !PRODUCT_IMAGE_OUTPUT_MIME_TYPES.includes(
        file.type as (typeof PRODUCT_IMAGE_OUTPUT_MIME_TYPES)[number],
      )
    ) {
      throw new Error("Las imágenes deben llegar convertidas a JPG, PNG o WebP.");
    }

    if (file.size > MAX_PRODUCT_IMAGE_UPLOAD_BYTES) {
      throw new Error("Cada imagen debe pesar como máximo 3 MiB después de optimizarse.");
    }

    return true;
  });
}

async function validateProductImageContents(files: File[]) {
  for (const file of files) {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const detectedType = detectProductImageOutputMimeType(header);

    if (!detectedType || detectedType !== file.type) {
      throw new Error("Una imagen no coincide con su formato JPG, PNG o WebP declarado.");
    }
  }
}

type OperationalProductSnapshot = {
  id: string;
  slug: string;
  status: ProductStatus;
  category_id: string;
  cost: number | null;
  cost_source_purchase_item_id: string | null;
  historical_identity: boolean;
  family_id: string | null;
  price: number | string;
  transfer_price: number | string | null;
  cost_usd: number | string | null;
  markup_percent: number | string | null;
};

async function assertOperationalProduct(productId: string) {
  const { data, error } = await getSupabaseAdminClient()
    .from("products")
    .select(
      "id, slug, status, category_id, cost, cost_source_purchase_item_id, historical_identity, family_id, price, transfer_price, cost_usd, markup_percent",
    )
    .eq("id", productId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error("El producto no existe.");
  }

  // An unknown identity is never treated as operational.
  if (data.historical_identity !== false) {
    throw new Error("Las identidades historicas no admiten modificaciones operativas.");
  }

  if (isSupersededYaraRosa(data)) {
    throw new Error("Esta identidad de Yara Rosa se conserva solo para trazabilidad. Usar lattafa-yara-rosa.");
  }

  return data as OperationalProductSnapshot;
}

function persistedProductState(row: {
  id: string;
  status: string;
  updated_at: string;
  slug: string;
  category_id: string;
}): PersistedProductState {
  return {
    id: row.id,
    status: row.status as ProductStatus,
    updatedAt: row.updated_at,
    slug: row.slug,
    categoryId: row.category_id,
  };
}

// Runs after the write is committed: if the category cannot be read, every section is refreshed instead of failing.
async function revalidateOperationalProductPaths(
  product: OperationalProductSnapshot,
  extraPaths: string[] = [],
) {
  const category = await getProductCategoryInfo(product.category_id).catch(() => null);
  revalidateProducts("producto", [{
    productId: product.id,
    slug: product.slug,
    categorySlugs: category ? [category.slug] : undefined,
  }], extraPaths);
}

async function saveProductForm(formData: FormData, operationType: "create_product" | "update_product"): Promise<ProductFormActionState> {
  const payload = readProductForm(formData);
  const operationKey = String(formData.get("operationKey") ?? "");
  const productId = payload.productId;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const expectedVersion = operationType === "update_product" ? String(formData.get("expectedVersion") ?? "") : null;
  if (!uuid.test(operationKey) || !uuid.test(productId) ||
    (operationType === "update_product" && !/^[0-9a-f]{64}$/.test(expectedVersion ?? ""))) {
    throw new ProductSaveError("Recarga el formulario antes de guardar.", "reload");
  }
  const files = getProductImageFiles(formData);
  await validateProductImageContents(files);
  const requestHash = await fingerprintProductSubmission(formData, files);
  const service = createProductSaveService({ operationKey, operationType, productId, expectedVersion, requestHash }, files);
  const { result, plan } = await service.save(async () => {
    const existing = operationType === "update_product" ? await assertOperationalProduct(productId) : null;
    if (existing) {
      assertProductStatusTransition({
        currentStatus: existing.status, nextStatus: payload.product.status,
        historicalIdentity: existing.historical_identity,
      });
      if (await service.version() !== expectedVersion) {
        throw new ProductSaveError("El producto cambio desde que lo abriste. Recarga antes de guardar.", "reload");
      }
    }
    // A dollar product keeps the cost of the MEP quote and the % of the dollar page.
    if (existing?.cost_usd != null) {
      if ("markup_percent" in payload.product) throw new Error("El % de este producto se cambia en Dólar.");
      payload.product.cost = existing.cost === null ? null : Number(existing.cost);
    }
    const markup = "markup_percent" in payload.product ? payload.product.markup_percent ?? null
      : existing?.markup_percent == null ? null : Number(existing.markup_percent);
    const cost = payload.product.cost;
    // Owner decision 21/12/2026: with a cost and its %, both prices come from them. The database derives them again
    // after the write; a family SKU writes its stored prices so the family check passes, and gets its own list.
    const priced = markup !== null && cost !== null && cost > 0;
    if (priced) {
      if (existing?.family_id) {
        payload.product.price = Number(existing.price);
        payload.product.transfer_price = existing.transfer_price === null ? null : Number(existing.transfer_price);
      } else {
        const cash = cashPriceFromCost(cost, markup);
        payload.product.transfer_price = cash;
        payload.product.price = listPriceFromCash(cash);
      }
    }
    const described = await applyDescriptionFallbacks(payload);
    // Saved from the calculator form: the cash price becomes the one the store charges (stored_cash migration).
    const cashApproved = !priced && formData.get("cashPriceApproval") === "calculator";
    if (cashApproved) {
      // A family SKU approves only its cash price (owner decision 09/12/2026); its list price stays with the family.
      if (existing?.family_id && Number(described.price) !== Number(existing.price)) throw new Error("El precio de lista de este SKU se administra desde su familia.");
      const cash = described.transfer_price;
      if (cash === null || cash <= 0 || cash > described.price) throw new Error("Ingresá un precio de contado mayor que cero y no superior al de lista.");
    }
    // Only an editor that rendered the volume field replaces it; a save without the field keeps the stored volume.
    const volumeManaged = formData.has(getCatalogAttributeFieldMarker(CATALOG_ATTRIBUTE_KEYS.volume));
    // Only the simple product editor declares web visibility; a family SKU keeps it on its family page.
    const webVisibleManaged = formData.get("webVisibleManaged") === "true";
    if (webVisibleManaged && existing?.family_id) throw new Error("La visibilidad de este SKU se administra desde su familia.");
    const product = {
      ...described,
      ...(cashApproved ? { cash_price_approved: true as const } : {}),
      ...(volumeManaged ? { volume_managed: true as const } : {}),
      ...(webVisibleManaged ? { web_visible: formData.get("webVisible") === "on" } : {}),
    };
    const category = await getProductCategoryInfo(product.category_id);
    const previousCategory = existing && existing.category_id !== product.category_id
      ? await getProductCategoryInfo(existing.category_id) : null;
    const attributes = buildProductAttributes(payload, category?.slug ?? "", formData);
    // Owner request 11/12/2026: the Mates-section card characteristics, typed in the form that renders them.
    // A family SKU shares them with its whole family (202612110002_card_features_admin).
    const cardFeaturesManaged = formData.has(CARD_FEATURE_MARKER) && isMateroSubcategory(category?.slug ?? "");
    if (cardFeaturesManaged) {
      parseCardFeatures(formData.getAll(CARD_FEATURE_INPUT)).forEach((value, index) =>
        attributes.push({ name: CARD_FEATURE_ATTRIBUTE, value, sort_order: 200 + index }));
    }
    const { images, uploads } = await service.buildImages(product.name);
    if (existing && await service.version() !== expectedVersion) {
      throw new ProductSaveError("El producto cambio mientras preparabas el guardado. Recarga.", "reload");
    }
    return {
      requestHash, payload: { product: cardFeaturesManaged ? { ...product, card_features_managed: true as const } : product, attributes, images }, uploads,
      previousSlug: existing?.slug,
      categorySlugs: [category?.slug, previousCategory?.slug].filter((slug): slug is string => Boolean(slug)),
    };
  });
  const persisted = result.product;
  // Post-commit and failure-safe: a cache failure never turns a committed save into an error.
  revalidateProducts("producto", [{ productId, slug: persisted.slug, previousSlug: plan.previousSlug, categorySlugs: plan.categorySlugs }]);
  return {
    status: "success",
    message: operationType === "create_product" ? "Producto creado correctamente." : "Producto actualizado correctamente.",
    productId, version: result.version, submissionId: crypto.randomUUID(),
    persistedProduct: persistedProductState(persisted),
  };
}

export async function createProduct(
  _previousState: ProductFormActionState,
  formData: FormData,
): Promise<ProductFormActionState> {
  try {
    await requireAdminActionSession();
    return await saveProductForm(formData, "create_product");
  } catch (error) {
    return productFormErrorState(error);
  }
}

export async function updateProduct(
  _previousState: ProductFormActionState,
  formData: FormData,
): Promise<ProductFormActionState> {
  try {
    await requireAdminActionSession();
    const { data: presentation, error } = await getSupabaseAdminClient().from("component_recipes").select("id").eq("presentation_product", String(formData.get("productId") ?? "")).maybeSingle();
    if (error || presentation) throw new Error("Esta presentación se edita únicamente en modo fotografías.");
    return await saveProductForm(formData, "update_product");
  } catch (error) {
    return productFormErrorState(error);
  }
}

export async function updateComponentGallery(_state: ProductFormActionState, form: FormData): Promise<ProductFormActionState> {
  try {
    await requireAdminActionSession();
    const connector = galleryConnector(form.get("connector"));
    const productId = String(form.get("productId") ?? "");
    const operationKey = String(form.get("operationKey") ?? "");
    const expectedVersion = String(form.get("expectedVersion") ?? "");
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuid.test(productId) || !uuid.test(operationKey) || !/^[0-9a-f]{64}$/.test(expectedVersion)) throw new Error("Recargá el editor antes de guardar.");
    const files = getProductImageFiles(form);
    await validateProductImageContents(files);
    const requestHash = await fingerprintProductSubmission(form, files);
    const service = createProductSaveService({operationKey, operationType:"update_product", productId, expectedVersion, requestHash}, files, connector);
    const { result } = await service.save(async () => {
      const {data, error} = await getSupabaseAdminClient().from("component_recipes").select("id").eq("presentation_product",productId).single();
      if (error || !data) throw new Error("Presentación no disponible.");
      const {images, uploads} = await service.buildImages(`Cargador completo ${connector === "cc" ? "USB-C a USB-C" : "USB-C a Lightning"}`);
      return {requestHash, payload:{product:{},attributes:[],images,connector},uploads,categorySlugs:[]};
    });
    revalidateComponentGallery(productId);
    return {status:"success",message:"Fotografías guardadas. No se modificaron datos comerciales.",productId,version:result.version,submissionId:crypto.randomUUID()};
  } catch (error) { return productFormErrorState(error); }
}

function revalidateComponentGallery(productId: string) {
  revalidateAfterWrite("galería de componentes", ["/", "/accesorios", "/buscar", "/carrito", `/admin/productos/${productId}/editar`, ...(["cc","lightning"] as const).map(c => `/producto/combo-${productId}-${c}`)], { publicCatalog: true });
}

async function editComponentImage(form: FormData, action: "primary" | "previous" | "next" | "delete") {
  const connector = galleryConnector(form.get("connector"));
  const productId = String(form.get("productId") ?? "");
  const {error} = await getSupabaseAdminClient().rpc("edit_component_gallery_image", {
    p_product_id:productId,p_connector:connector,p_image_id:String(form.get("imageId") ?? ""),p_action:action,
  });
  if (error) throw new Error("No se pudo actualizar la fotografía. Recargá el editor y verificá el resultado.");
  revalidateComponentGallery(productId);
  return componentGalleryPath(productId,connector);
}

async function requireOrdinaryImageEditor(form: FormData) {
  const {data,error} = await getSupabaseAdminClient().from("component_recipes").select("id").eq("presentation_product",String(form.get("productId") ?? "")).maybeSingle();
  if (error || data) throw new Error("Abrí el editor de fotografías con el conector correspondiente.");
}

export type QuickEditActionState = {
  status: "idle" | "success" | "error";
  message: string;
  submissionId?: string;
};

const QUICK_EDIT_COLUMNS =
  "id, slug, status, category_id, price, transfer_price, cash_price_approved_at, cost, stock, web_visible, featured, family_id, cost_usd, markup_percent, historical_identity, updated_at";

/**
 * Products list quick edit: the changed fields of one product in one save. The write only lands if nobody saved the
 * product since the list was loaded (updated_at), and stock goes through the audited adjustment with its reason.
 */
export async function quickEditProduct(_state: QuickEditActionState, formData: FormData): Promise<QuickEditActionState> {
  const submissionId = String(formData.get("submissionId") ?? "");
  try {
    const user = await requireAdminActionSession();
    const productId = String(formData.get("productId") ?? "").trim();
    const expectedUpdatedAt = String(formData.get("expectedUpdatedAt") ?? "").trim();
    if (!productId || !expectedUpdatedAt) throw new Error("Falta el producto a guardar.");

    const operational = await assertOperationalProduct(productId);
    const supabase = getSupabaseAdminClient();
    const { data: row, error: readError } = await supabase.from("products").select(QUICK_EDIT_COLUMNS).eq("id", productId).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!row) throw new Error("El producto no existe.");
    if (row.updated_at !== expectedUpdatedAt) throw new Error("Este producto cambió desde que abriste la lista. Recargá la página y volvé a editarlo.");

    const plan = planQuickEdit({
      price: Number(row.price),
      cash: getEffectiveCashPrice({ price: Number(row.price), transfer_price: row.transfer_price === null ? null : Number(row.transfer_price), cash_price_approved_at: row.cash_price_approved_at }),
      cost: row.cost === null ? null : Number(row.cost),
      stock: row.stock,
      status: row.status,
      web_visible: row.web_visible,
      featured: row.featured,
      family_id: row.family_id,
      cost_usd: row.cost_usd === null ? null : Number(row.cost_usd),
      markup: row.markup_percent === null ? null : Number(row.markup_percent),
      historical_identity: row.historical_identity,
    }, formData);

    if (Object.keys(plan.update).length > 0) {
      const { data: written, error } = await supabase
        .from("products")
        .update({ ...plan.update, ...(plan.approveCash ? { cash_price_approved_at: new Date().toISOString() } : {}) })
        .eq("id", productId)
        .eq("historical_identity", false)
        .eq("updated_at", expectedUpdatedAt)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!written) throw new Error("Este producto cambió desde que abriste la lista. Recargá la página y volvé a editarlo.");
    }

    if (plan.stock) {
      try {
        await adjustInventoryStock({ productId, newStock: plan.stock.newStock, reason: plan.stock.reason, createdBy: user.id });
      } catch (error) {
        await revalidateOperationalProductPaths(operational, ["/admin/inventario"]);
        const detail = error instanceof Error ? error.message : "error desconocido";
        throw new Error(Object.keys(plan.update).length > 0 ? `Se guardaron los demás cambios, pero no el stock: ${detail}` : detail);
      }
    }

    await revalidateOperationalProductPaths(operational, plan.stock ? ["/admin/inventario"] : []);
    return { status: "success", message: "Guardado.", submissionId };
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "No se pudo guardar.", submissionId };
  }
}

export type InventoryAdjustmentActionState = {
  status: "idle" | "success" | "no_change" | "error";
  message: string;
  newStock?: number;
  movementId?: string;
};

export async function updateProductStock(
  _previousState: InventoryAdjustmentActionState,
  formData: FormData,
): Promise<InventoryAdjustmentActionState> {
  try {
    const user = await requireAdminActionSession();
    const productId = String(formData.get("productId") ?? "").trim();
    const reason = String(formData.get("reason") ?? "").trim();

    if (!productId) {
      throw new Error("Falta el ID del producto.");
    }

    const existingProduct = await assertOperationalProduct(productId);

    if (!reason) {
      throw new Error("El motivo del ajuste es obligatorio.");
    }

    const newStock = parseStock(formData.get("newStock"));
    const result = await adjustInventoryStock({
      productId,
      newStock,
      reason,
      createdBy: user.id,
    });

    await revalidateOperationalProductPaths(existingProduct, ["/admin/inventario"]);

    if (result.status === "no_change") {
      return {
        status: "no_change",
        message: "El stock ya tenía ese valor. No se creó ningún movimiento.",
        newStock: result.new_stock,
      };
    }

    return {
      status: "success",
      message: `Stock ajustado de ${result.previous_stock} a ${result.new_stock}.`,
      newStock: result.new_stock,
      movementId: result.movement_id ?? undefined,
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? error.message
          : "No se pudo ajustar el stock.",
    };
  }
}


export async function setPrimaryProductImage(formData: FormData) {
  await requireAdminActionSession();
  if (formData.has("connector")) redirect(await editComponentImage(formData,"primary"));
  await requireOrdinaryImageEditor(formData);

  const productId = String(formData.get("productId") ?? "");
  const imageId = String(formData.get("imageId") ?? "");
  const returnTo = safeProductsReturn(formData.get("returnTo"));

  if (!productId || !imageId) {
    throw new Error("Faltan datos para marcar la imagen principal.");
  }

  const existingProduct = await assertOperationalProduct(productId);

  const supabase = getSupabaseAdminClient();
  const { data: image, error: imageError } = await supabase
    .from("product_images")
    .select("id")
    .eq("id", imageId)
    .eq("product_id", productId)
    .maybeSingle();

  if (imageError) {
    throw new Error(imageError.message);
  }

  if (!image) {
    throw new Error("La imagen no pertenece a este producto.");
  }

  // Mark the chosen photo first and clear the others after: if the second write fails the product keeps a main
  // photo (two marked ones still show the first by order) instead of none (admin review 27/11).
  const { error: updateError } = await supabase
    .from("product_images")
    .update({ is_primary: true })
    .eq("id", imageId)
    .eq("product_id", productId);

  if (updateError) {
    throw new Error(updateError.message);
  }

  const { error: resetError } = await supabase
    .from("product_images")
    .update({ is_primary: false })
    .eq("product_id", productId)
    .neq("id", imageId);

  if (resetError) {
    throw new Error(resetError.message);
  }

  await revalidateOperationalProductPaths(existingProduct);
  redirect(returnTo);
}

export async function moveProductImage(formData: FormData) {
  await requireAdminActionSession();
  if (formData.has("connector")) {
    const direction = String(formData.get("direction"));
    if (direction !== "previous" && direction !== "next") throw new Error("Dirección inválida.");
    redirect(await editComponentImage(formData,direction));
  }
  await requireOrdinaryImageEditor(formData);

  const productId = String(formData.get("productId") ?? "");
  const imageId = String(formData.get("imageId") ?? "");
  const direction = String(formData.get("direction") ?? "");
  const returnTo = safeProductsReturn(formData.get("returnTo"));

  if (!productId || !imageId || !["previous", "next"].includes(direction)) {
    throw new Error("Faltan datos para reordenar la imagen.");
  }

  const existingProduct = await assertOperationalProduct(productId);

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("product_images")
    .select("id, sort_order")
    .eq("product_id", productId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  const images = data ?? [];
  const currentIndex = images.findIndex((image) => image.id === imageId);
  const targetIndex = direction === "previous" ? currentIndex - 1 : currentIndex + 1;

  if (currentIndex === -1) throw new Error("La imagen no pertenece a este producto.");
  if (targetIndex < 0 || targetIndex >= images.length) redirect(returnTo);

  const current = images[currentIndex];
  const target = images[targetIndex];
  const temporaryOrder = Math.min(...images.map((image) => image.sort_order)) - 1;
  const { error: temporaryError } = await supabase
    .from("product_images")
    .update({ sort_order: temporaryOrder })
    .eq("id", current.id)
    .eq("product_id", productId);
  if (temporaryError) throw new Error(temporaryError.message);

  const { error: targetError } = await supabase
    .from("product_images")
    .update({ sort_order: current.sort_order })
    .eq("id", target.id)
    .eq("product_id", productId);
  if (targetError) {
    await supabase
      .from("product_images")
      .update({ sort_order: current.sort_order })
      .eq("id", current.id)
      .eq("product_id", productId);
    throw new Error(targetError.message);
  }

  const { error: currentError } = await supabase
    .from("product_images")
    .update({ sort_order: target.sort_order })
    .eq("id", current.id)
    .eq("product_id", productId);
  if (currentError) {
    await supabase
      .from("product_images")
      .update({ sort_order: target.sort_order })
      .eq("id", target.id)
      .eq("product_id", productId);
    await supabase
      .from("product_images")
      .update({ sort_order: current.sort_order })
      .eq("id", current.id)
      .eq("product_id", productId);
    throw new Error(currentError.message);
  }

  await revalidateOperationalProductPaths(existingProduct);
  redirect(returnTo);
}

export async function deleteProductImage(
  _previousState: ProductImageActionState,
  formData: FormData,
): Promise<ProductImageActionState> {
  try {
    await requireAdminActionSession();

    const productId = String(formData.get("productId") ?? "");
    const imageId = String(formData.get("imageId") ?? "");
    if (formData.has("connector")) {
      await editComponentImage(formData,"delete");
      return {status:"success",message:"La imagen se quitó de esta presentación. El archivo se conserva para limpieza segura.",submissionId:crypto.randomUUID()};
    }
    await requireOrdinaryImageEditor(formData);

    if (!productId || !imageId) {
      throw new Error("Faltan datos para eliminar la imagen.");
    }

    const existingProduct = await assertOperationalProduct(productId);
    const supabase = getSupabaseAdminClient();
    const result = await deleteProductImageWithCompensation(
      createSupabaseProductImageDeleteGateway(supabase),
      { productId, imageId },
    );

    await revalidateOperationalProductPaths(existingProduct);

    return {
      status: "success",
      message: result.storagePreservedForSharedReference
        ? "La imagen se quito del producto. El archivo compartido se conservo."
        : result.storageRetainedForDeferredCleanup
          ? "La imagen se quito del producto. El archivo se conservo para una limpieza segura posterior."
          : "La imagen se quito del producto.",
      submissionId: crypto.randomUUID(),
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? error.message
          : "No se pudo eliminar la imagen.",
      submissionId: crypto.randomUUID(),
    };
  }
}

