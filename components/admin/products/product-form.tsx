"use client";
import { UnsavedChangesGuard } from "@/components/admin/unsaved-changes-guard";
import { adminMoney } from "@/lib/admin/money";

import { MAX_UPLOAD_FILE_BYTES, assertUploadFormData, UploadLimitError } from "@/lib/uploads/limits";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import {
  deleteProductImage,
  moveProductImage,
  setPrimaryProductImage,
  type ProductFormActionState,
  type ProductImageActionState,
} from "@/app/admin/productos/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import {
  CATALOG_ATTRIBUTE_KEYS,
  getAttributeFieldsForCategory,
  getCatalogAttributeFieldMarker,
  getCatalogAttributeInputName,
  getCatalogAttributeValues,
  type CatalogAttributeField,
} from "@/lib/catalog/attribute-config";
import { MATE_PRODUCT_TYPES, PRODUCT_ATTRIBUTE_NAMES } from "@/lib/product-taxonomy";
import {
  CARD_FEATURE_INPUT,
  CARD_FEATURE_LIMIT,
  CARD_FEATURE_MARKER,
  CARD_FEATURE_MAX_LENGTH,
  storedCardFeatures,
} from "@/lib/catalog/mate-card-features";
import { isMateroSubcategory } from "@/lib/catalog/matero-taxonomy";
import { PRODUCT_IMAGE_ACCEPT } from "@/lib/products/product-image-files";
import { prepareProductImage } from "@/lib/products/client-image-preparation";
import type { AdminCategory, AdminProduct } from "@/services/admin";
import { calculateListFromSpecial, parseAdminMoneyCents } from "@/lib/products/admin-price-calculation";
import { calculatePerfumePricePolicy, supportsPerfumePricePolicy } from "@/lib/products/perfume-price-policy";
import { getEffectiveCashPrice } from "@/lib/web-transfer-pricing";
import { productStatusLabel } from "@/lib/products/product-availability";
import { PriceCalculatorPreview } from "./price-calculator-preview";

type ProductFormProps = {
  action: (
    previousState: ProductFormActionState,
    formData: FormData,
  ) => Promise<ProductFormActionState>;
  categories: AdminCategory[];
  product?: AdminProduct;
  submitLabel: string;
  connector?: "cc" | "lightning";
};

function ProductFormFields({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  if (!collapsed) return children;
  return (
    <details className="mt-5 border-t border-sf-border pt-2">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-sf-olive-strong">Ver otros datos del producto</summary>
      {children}
    </details>
  );
}

const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
const INITIAL_ACTION_STATE: ProductFormActionState = {
  status: "idle",
  message: "",
};
const INITIAL_IMAGE_ACTION_STATE: ProductImageActionState = {
  status: "idle",
  message: "",
};

function formatFileSize(size: number) {
  if (size < 1024 * 1024) {
    return `${Math.round(size / 1024)} KB`;
  }

  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function replaceSelectedFiles(input: HTMLInputElement, files: File[]) {
  const dataTransfer = new DataTransfer();

  for (const file of files) {
    dataTransfer.items.add(file);
  }

  input.files = dataTransfer.files;
}

function getAttribute(product: AdminProduct | undefined, name: string) {
  return (
    product?.product_attributes?.find((attribute) => attribute.name === name)
      ?.value ?? ""
  );
}

function CatalogAttributeControl({
  field,
  product,
}: {
  field: CatalogAttributeField;
  product?: AdminProduct;
}) {
  const inputName = getCatalogAttributeInputName(field.key);
  const selectedValues = getCatalogAttributeValues(
    product?.product_attributes,
    field.key,
  );

  if (field.input === "boolean") {
    return (
      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2">
        <input
          name={inputName}
          type="checkbox"
          value="true"
          defaultChecked={selectedValues.includes("true")}
          className="h-4 w-4 accent-sf-olive"
        />
        <span className="text-sm font-semibold">
          {field.label}
        </span>
      </label>
    );
  }

  if (field.input === "select") {
    return (
      <label className="grid content-start gap-2">
        <span className="text-sm font-semibold">
          {field.label}
        </span>
        {field.key === CATALOG_ATTRIBUTE_KEYS.volume ? <input type="hidden" name={getCatalogAttributeFieldMarker(field.key)} value="1" /> : null}
        <select
          name={inputName}
          defaultValue={selectedValues[0] ?? ""}
          className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
        >
          <option value="">Sin especificar</option>
          {field.options.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <fieldset className="min-w-0 rounded-xl border border-sf-border bg-sf-canvas p-4">
      <legend className="px-1 text-sm font-semibold">
        {field.label}
      </legend>
      <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2">
        {field.options.map((item) => (
          <label
            key={item.value}
            className="flex min-w-0 items-start gap-2 rounded-xl bg-sf-surface px-3 py-2 text-sm text-sf-muted"
          >
            <input
              name={inputName}
              type="checkbox"
              value={item.value}
              defaultChecked={selectedValues.includes(item.value)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-sf-olive"
            />
            <span className="min-w-0 break-words">{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function getSortedImages(product: AdminProduct | undefined) {
  return [...(product?.product_images ?? [])].sort((first, second) => {
    return first.sort_order - second.sort_order;
  });
}

function ProductStatusControl({ initialStatus }: { initialStatus: string }) {
  const [status, setStatus] = useState(initialStatus);

  return (
    <label className="grid gap-2">
      <span className="text-sm font-semibold">Estado</span>
      <select
        name="status"
        value={status}
        onChange={(event) => setStatus(event.target.value)}
        className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
      >
        {PRODUCT_STATUSES.map((productStatus) => (
          <option key={productStatus} value={productStatus}>
            {productStatusLabel(productStatus)}
          </option>
        ))}
      </select>
    </label>
  );
}

// A family SKU is shown or hidden from its family page; a simple product, here.
function WebVisibleControl({ initialVisible }: { initialVisible: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-3 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 md:col-span-2">
      <input type="hidden" name="webVisibleManaged" value="true" />
      <input name="webVisible" type="checkbox" defaultChecked={initialVisible} />
      <span className="text-sm font-semibold">Visible en la web</span>
    </label>
  );
}

function DeleteProductImageForm({
  productId,
  imageId,
  connector,
}: {
  productId: string;
  imageId: string;
  connector?: "cc" | "lightning";
}) {
  const router = useRouter();
  const handledSubmissionRef = useRef<string | undefined>(undefined);
  const [state, formAction, isPending] = useActionState(
    deleteProductImage,
    INITIAL_IMAGE_ACTION_STATE,
  );

  useEffect(() => {
    if (
      state.status !== "success" ||
      !state.submissionId ||
      handledSubmissionRef.current === state.submissionId
    ) {
      return;
    }

    handledSubmissionRef.current = state.submissionId;
    router.refresh();
  }, [router, state.status, state.submissionId]);

  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="imageId" value={imageId} />
      {connector ? <input type="hidden" name="connector" value={connector} /> : null}
      <PendingSubmitButton
        pendingLabel="Eliminando..."
        confirmMessage="¿Eliminar esta foto del producto? No se puede deshacer desde el admin."
        disabled={isPending || state.status === "success"}
        className="w-full inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:cursor-not-allowed disabled:opacity-60"
      >
        Eliminar
      </PendingSubmitButton>
      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-xs font-semibold ${
            state.status === "error" ? "text-sf-danger" : "text-sf-success"
          }`}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

function ProductImageGalleryAdmin({ product, connector }: { product: AdminProduct; connector?: "cc" | "lightning" }) {
  const images = getSortedImages(product);
  const returnTo = `/admin/productos/${connector ? `combo-${product.id}-${connector}` : product.id}/editar`;

  return (
    <section className="mt-6 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-6">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-semibold">
            Imágenes actuales
          </h2>
        </div>
        <p className="max-w-md break-words text-sm text-sf-muted">
          La imagen marcada como principal se usa en catálogo, destacados y como primera imagen de la ficha.
        </p>
      </div>

      {images.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-sf-border bg-sf-canvas p-6 text-sm text-sf-muted">
          Este producto todavía no tiene imágenes cargadas.
        </div>
      ) : (
        <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image, index) => (
            <article
              key={image.id}
              className="min-w-0 overflow-hidden rounded-2xl border border-sf-border bg-sf-canvas"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-sf-heading">
                <Image
                  src={image.url}
                  alt={image.alt ?? product.name}
                  fill
                  unoptimized
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="grid min-w-0 gap-3 p-4">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      image.is_primary
                        ? "bg-sf-olive-soft text-sf-olive"
                        : "bg-sf-canvas text-sf-muted"
                    }`}
                  >
                    {image.is_primary ? "Principal" : "Galería"}
                  </span>
                  <span className="text-xs font-semibold text-sf-muted">
                    Orden {image.sort_order}
                  </span>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {!image.is_primary ? (
                    <form action={setPrimaryProductImage}>
                      <input type="hidden" name="productId" value={product.id} />
                      <input type="hidden" name="imageId" value={image.id} />
                      {connector ? <input type="hidden" name="connector" value={connector} /> : null}
                      <input type="hidden" name="slug" value={product.slug} />
                      <input type="hidden" name="returnTo" value={returnTo} />
                      <PendingSubmitButton
                        pendingLabel="Guardando..."
                        className="h-11 w-full rounded-xl bg-sf-olive px-4 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Hacer principal
                      </PendingSubmitButton>
                    </form>
                  ) : (
                    <div className="rounded-xl bg-sf-olive-soft px-4 py-2.5 text-center text-sm font-semibold text-sf-olive">
                      En uso
                    </div>
                  )}

                  <DeleteProductImageForm
                    productId={product.id}
                    imageId={image.id}
                    connector={connector}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-sf-border pt-3">
                  <span className="text-xs font-semibold text-sf-muted">
                    Ordenar imagen
                  </span>
                  <div className="flex gap-2">
                    <form action={moveProductImage}>
                      <input type="hidden" name="productId" value={product.id} />
                      <input type="hidden" name="imageId" value={image.id} />
                      {connector ? <input type="hidden" name="connector" value={connector} /> : null}
                      <input type="hidden" name="direction" value="previous" />
                      <input type="hidden" name="slug" value={product.slug} />
                      <input type="hidden" name="returnTo" value={returnTo} />
                      <PendingSubmitButton
                        pendingLabel="..."
                        disabled={index === 0}
                        title="Mover imagen a la izquierda"
                        aria-label="Mover imagen a la izquierda"
                        className="h-11 w-11 rounded-xl border border-sf-border bg-sf-surface text-lg font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        ←
                      </PendingSubmitButton>
                    </form>
                    <form action={moveProductImage}>
                      <input type="hidden" name="productId" value={product.id} />
                      <input type="hidden" name="imageId" value={image.id} />
                      {connector ? <input type="hidden" name="connector" value={connector} /> : null}
                      <input type="hidden" name="direction" value="next" />
                      <input type="hidden" name="slug" value={product.slug} />
                      <input type="hidden" name="returnTo" value={returnTo} />
                      <PendingSubmitButton
                        pendingLabel="..."
                        disabled={index === images.length - 1}
                        title="Mover imagen a la derecha"
                        aria-label="Mover imagen a la derecha"
                        className="h-11 w-11 rounded-xl border border-sf-border bg-sf-surface text-lg font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        →
                      </PendingSubmitButton>
                    </form>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function ProductForm({
  action,
  categories,
  product,
  submitLabel,
  connector,
}: ProductFormProps) {
  const router = useRouter();
  const calculatePriceEnabled = !product?.family_id && !connector;
  // A family SKU takes its list price from the family but approves its own cash price (owner decision 09/12/2026).
  const familySku = Boolean(product?.family_id);
  const [costInput, setCostInput] = useState(String(product?.cost ?? ""));
  // With the calculator the cash field holds the price the store charges today; saving approves it.
  const chargedCash = product && (calculatePriceEnabled || familySku) ? String(getEffectiveCashPrice({ price: product.price, transfer_price: product.transfer_price ?? null, cash_price_approved_at: product.cash_price_approved_at })) : String(product?.transfer_price ?? "");
  const [specialInput, setSpecialInput] = useState(chargedCash);
  const [listInput, setListInput] = useState(String(product?.price ?? 0));
  const [listPriceApplied, setListPriceApplied] = useState(false);
  const [perfumePriceApplied, setPerfumePriceApplied] = useState(false);
  const [pricingType, setPricingType] = useState(getAttribute(product, PRODUCT_ATTRIBUTE_NAMES.type));
  const [pricingName, setPricingName] = useState(product?.name ?? "");
  let proposedList: ReturnType<typeof calculateListFromSpecial> | null = null;
  let calculationError = "";
  if (calculatePriceEnabled) {
    try { if (specialInput.trim()) proposedList = calculateListFromSpecial(specialInput); }
    catch (error) { calculationError = error instanceof Error ? error.message : "Revisá el precio especial."; }
  }

  const formRef = useRef<HTMLFormElement>(null);
  const requestRef = useRef<FormData | null>(null);
  const lastSubmissionRef = useRef<FormData | null>(null);
  const submitLockRef = useRef(false);
  const reservedIdRef = useRef(product?.id);
  const versionRef = useRef(product?.save_version);
  async function submitProduct(previousState: ProductFormActionState, data: FormData) {
    if (!requestRef.current) {
      reservedIdRef.current ??= crypto.randomUUID();
      data.set("productId", reservedIdRef.current);
      data.set("operationKey", crypto.randomUUID());
      if (product) data.set("expectedVersion", versionRef.current ?? "");
      requestRef.current = data;
    }
    lastSubmissionRef.current = requestRef.current;
    try {
      assertUploadFormData(requestRef.current);
      const result = await action(previousState, requestRef.current);
      if (result.status === "success") versionRef.current = result.version;
      if (result.status === "success" || result.retryMode === "new" || result.retryMode === "reload") {
        requestRef.current = null;
      }
      return result;
    } catch (error) {
      if (error instanceof UploadLimitError) {
        requestRef.current = null;
        return { status: "error", retryMode: "new", message: error.message } as ProductFormActionState;
      }
      return { status: "error", retryMode: "retry", message: "No se recibió confirmación. Reintentá el mismo guardado." } as ProductFormActionState;
    } finally {
      submitLockRef.current = false;
    }
  }
  const [actionState, formAction, isSubmitting] = useActionState(
    submitProduct,
    INITIAL_ACTION_STATE,
  );
  const handledSubmissionRef = useRef<string | undefined>(undefined);
  const restoredActionRef = useRef<ProductFormActionState | null>(null);
  const [imageStatus, setImageStatus] = useState("");
  const [isOptimizingImage, setIsOptimizingImage] = useState(false);
  const [pendingImages, setPendingImages] = useState<
    { id: string; file: File; previewUrl: string }[]
  >([]);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef(new Set<string>());
  const [selectedCategoryId, setSelectedCategoryId] = useState(
    product?.category_id ?? "",
  );
  const selectedCategory = categories.find(
    (category) => category.id === selectedCategoryId,
  );
  const catalogAttributeFields = getAttributeFieldsForCategory(
    selectedCategory?.slug ?? "",
  );
  const cardFeatures = storedCardFeatures(product?.product_attributes);
  const perfumePolicyEligible = calculatePriceEnabled && supportsPerfumePricePolicy(selectedCategory?.slug ?? "", pricingName, pricingType);
  let perfumeSuggestion: ReturnType<typeof calculatePerfumePricePolicy> | null = null;
  try { if (perfumePolicyEligible && costInput.trim()) perfumeSuggestion = calculatePerfumePricePolicy(costInput); }
  catch { /* No suggestion until a valid cost is entered; the server validates again on save. */ }
  // Owner decision 27/11/2026: in full perfumes a new cost moves the prices to cost + 40%. Opening the editor or an
  // invalid cost never touches them, and other products keep their prices.
  function changeCost(value: string) {
    setCostInput(value);
    setPerfumePriceApplied(false);
    if (!perfumePolicyEligible) return;
    try {
      const prices = calculatePerfumePricePolicy(value);
      setSpecialInput(prices.specialText);
      setListInput(prices.listText);
      setListPriceApplied(true);
      setPerfumePriceApplied(true);
    } catch { /* Keep the last prices until the cost is valid. */ }
  }


  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    // React resets uncontrolled inputs after an action, including a returned error.
    // Keep the submitted values and converted files available for a safe retry.
    const data = lastSubmissionRef.current;
    if (data && formRef.current && actionState.status !== "idle" && restoredActionRef.current !== actionState) {
      restoredActionRef.current = actionState;
      for (const element of Array.from(formRef.current.elements)) {
        if (element instanceof HTMLInputElement && element.type === "checkbox") {
          element.checked = data.getAll(element.name).includes(element.value);
        } else if ((element instanceof HTMLInputElement && element.type !== "file" && element.type !== "hidden") || element instanceof HTMLTextAreaElement) {
          element.value = String(data.get(element.name) ?? "");
        } else if (element instanceof HTMLSelectElement) {
          for (const option of Array.from(element.options)) option.selected = data.getAll(element.name).includes(option.value);
        }
      }
      syncPendingFiles(pendingImages);
    }
    if (
      actionState.status !== "success" ||
      !actionState.submissionId ||
      handledSubmissionRef.current === actionState.submissionId
    ) {
      return;
    }

    handledSubmissionRef.current = actionState.submissionId;

    for (const image of pendingImages) {
      URL.revokeObjectURL(image.previewUrl);
      previewUrlsRef.current.delete(image.previewUrl);
    }
    setPendingImages([]);
    syncPendingFiles([]);
    setImageStatus(actionState.message);

    if (product) {
      router.refresh();
      return;
    }

    if (actionState.productId) {
      router.replace(`/admin/productos/${actionState.productId}/editar`);
    }
  }, [actionState, pendingImages, product, router]);

  function syncPendingFiles(nextImages: { file: File }[]) {
    if (imageInputRef.current) {
      replaceSelectedFiles(
        imageInputRef.current,
        nextImages.map((image) => image.file),
      );
    }
  }

  function removePendingImage(imageId: string) {
    setPendingImages((current) => {
      const removed = current.find((image) => image.id === imageId);
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
        previewUrlsRef.current.delete(removed.previewUrl);
      }
      const next = current.filter((image) => image.id !== imageId);
      syncPendingFiles(next);
      setImageStatus(
        next.length === 0
          ? ""
          : `${next.length} imagen${next.length === 1 ? "" : "es"} seleccionada${next.length === 1 ? "" : "s"}.`,
      );
      return next;
    });
  }

  async function handleProductImagesChange(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);

    if (files.length === 0) {
      setImageStatus("");
      return;
    }

    setIsOptimizingImage(true);
    setImageStatus(
      `Preparando ${files.length} imagen${files.length === 1 ? "" : "es"}...`,
    );

    try {
      const optimizedFiles: File[] = [];

      for (const file of files) {
        optimizedFiles.push(await prepareProductImage(file));
      }

      if ([...pendingImages.map(image=>image.file), ...optimizedFiles].reduce((sum,file)=>sum+file.size,0)>MAX_UPLOAD_FILE_BYTES) throw new Error("Las imágenes deben sumar como máximo 3 MiB. Cargalas en tandas.");
      const additions = optimizedFiles.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.add(previewUrl);
        return { id: crypto.randomUUID(), file, previewUrl };
      });
      const nextImages = [...pendingImages, ...additions];
      setPendingImages(nextImages);
      replaceSelectedFiles(input, nextImages.map((image) => image.file));

      const originalSize = files.reduce((total, file) => total + file.size, 0);
      const optimizedSize = optimizedFiles.reduce(
        (total, file) => total + file.size,
        0,
      );

      setImageStatus(
        `${nextImages.length} imagen${nextImages.length === 1 ? "" : "es"} seleccionada${nextImages.length === 1 ? "" : "s"}. Último lote: ${formatFileSize(originalSize)} -> ${formatFileSize(optimizedSize)}.`,
      );
    } catch (error) {
      console.warn("[product-image-compression] No se pudieron optimizar imágenes", {
        fileCount: files.length,
        error: error instanceof Error ? error.message : "unknown",
      });
      replaceSelectedFiles(
        input,
        pendingImages.map((image) => image.file),
      );
      setImageStatus(
        error instanceof Error
          ? error.message
          : "No se pudieron preparar las imágenes. Volvé a seleccionarlas.",
      );
    } finally {
      setIsOptimizingImage(false);
    }
  }

  return (
    <>
      {product ? <ProductImageGalleryAdmin product={product} connector={connector} /> : null}

      <form
        ref={formRef}
        action={formAction}
        onSubmit={(event) => {
          if (submitLockRef.current || isOptimizingImage || actionState.retryMode === "reload") {
            event.preventDefault();
            return;
          }
          submitLockRef.current = true;
        }}
        // A required field inside the collapsed «Ver otros datos del producto» opens it so the browser can show the error.
        onInvalidCapture={(event) => { (event.target as HTMLElement).closest("details")?.setAttribute("open", ""); }}
        className="mt-6 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-6"
      >
        <UnsavedChangesGuard savedRevision={actionState.status === "success" ? actionState.submissionId : undefined} />
        {product ? <input type="hidden" name="productId" value={product.id} /> : null}
        {connector ? <input type="hidden" name="connector" value={connector} /> : null}
        {/* Photos open the form, right under «Imágenes actuales», never inside the collapsed details. */}
        <fieldset disabled={isSubmitting || actionState.retryMode === "retry" || actionState.retryMode === "reload"} className="mb-6 grid min-w-0 gap-3">
          <span className="text-sm font-semibold">Agregar imágenes</span>
          <input
            ref={imageInputRef}
            name="productImages"
            type="file"
            accept={PRODUCT_IMAGE_ACCEPT}
            multiple
            disabled={isOptimizingImage}
            onChange={handleProductImagesChange}
            className="min-w-0 w-full max-w-full rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 text-sm outline-none transition file:mr-4 file:rounded-xl file:border-0 file:bg-sf-olive file:px-4 file:py-2 file:text-sm file:font-semibold file:text-sf-surface focus:border-sf-olive"
          />
          {imageStatus ? (
            <span role="status" aria-live="polite" aria-atomic="true" className="text-xs font-semibold text-sf-olive">
              {imageStatus}
            </span>
          ) : null}
          <span className="text-xs text-sf-muted">
            Subí JPG, PNG, WebP, HEIC o HEIF. Las fotos de iPhone se convierten y todas las imágenes se optimizan antes de guardar.
          </span>
          {pendingImages.length > 0 ? (
            <section className="grid min-w-0 gap-3 rounded-2xl border border-sf-olive/20 bg-sf-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-sf-heading">Nuevas imágenes</h3>
                <span className="text-xs font-semibold text-sf-olive">
                  {pendingImages.length} imagen{pendingImages.length === 1 ? "" : "es"} seleccionada{pendingImages.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {pendingImages.map((image, index) => (
                  <article key={image.id} className="min-w-0 overflow-hidden rounded-xl border border-sf-border bg-sf-surface">
                    <div className="relative aspect-square overflow-hidden bg-sf-heading">
                      <Image src={image.previewUrl} alt={`Vista previa ${index + 1}`} fill unoptimized sizes="(min-width: 1024px) 25vw, 50vw" className="h-full w-full object-cover" />
                    </div>
                    <div className="grid gap-2 p-3">
                      <p className="truncate text-xs font-semibold text-sf-muted" title={image.file.name}>{image.file.name}</p>
                      <button
                        type="button"
                        onClick={() => removePendingImage(image.id)}
                        className="min-h-11 rounded-xl border border-sf-border bg-sf-surface px-3 text-xs font-semibold text-sf-danger transition hover:border-sf-danger/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"
                      >
                        Quitar
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </fieldset>

        {calculatePriceEnabled && (
          // Approved calculator (Codex, 26/11/2026). «Aplicar precios» only fills the list and cash fields below;
          // saving the product stays the separate submit button. The legacy list/perfume validations do not apply.
          <PriceCalculatorPreview purchase={costInput} onPurchaseChange={changeCost}
            current={product ? {
              list: parseAdminMoneyCents(String(product.price)),
              cash: parseAdminMoneyCents(chargedCash),
            } : undefined}
            onApply={prices => { setListInput(prices.list); setSpecialInput(prices.cash); setListPriceApplied(false); setPerfumePriceApplied(false); }}
            onKeep={() => { setListInput(String(product?.price ?? 0)); setSpecialInput(chargedCash); setListPriceApplied(false); setPerfumePriceApplied(false); }}
          />
        )}
        <ProductFormFields collapsed={calculatePriceEnabled}>
        <fieldset disabled={isSubmitting || actionState.retryMode === "retry" || actionState.retryMode === "reload"} className="grid min-w-0 gap-5 md:grid-cols-2">
          {!connector ? <>
          <label className="grid gap-2">
            <span className="text-sm font-semibold">Categoría</span>
            <select
              name="categoryId"
              required
              value={selectedCategoryId}
              onChange={(event) => { setSelectedCategoryId(event.target.value); setPerfumePriceApplied(false); }}
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            >
              <option value="">Seleccionar categoría</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <ProductStatusControl
            key={
              actionState.submissionId ??
              `${product?.id ?? "new"}:${product?.status ?? "draft"}`
            }
            initialStatus={
              actionState.persistedProduct?.status ?? product?.status ?? "draft"
            }
          />

          {!familySku ? <WebVisibleControl initialVisible={product?.web_visible ?? true} /> : null}

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Nombre</span>
            <input
              name="name"
              onChange={(event) => { setPricingName(event.target.value); setPerfumePriceApplied(false); }}
              required
              defaultValue={product?.name ?? ""}
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Slug</span>
            <input
              name="slug"
              defaultValue={product?.slug ?? ""}
              placeholder="Se genera automáticamente si queda vacío"
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          <label className="grid gap-2 md:col-span-2">
            <span className="text-sm font-semibold">Descripción corta</span>
            <input
              name="shortDescription"
              defaultValue={product?.short_description ?? ""}
              placeholder="Si queda vacía, se genera automáticamente"
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          <label className="grid gap-2 md:col-span-2">
            <span className="text-sm font-semibold">Descripción</span>
            <textarea
              name="description"
              defaultValue={product?.description ?? ""}
              placeholder="Si queda vacía, se genera una descripción comercial editable"
              rows={5}
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Precio lista</span>
            <input
              name="price"
              readOnly={familySku}
              type="number"
              min="0"
              step="0.01"
              required
              value={listInput}
              onChange={(event) => { setListInput(event.target.value); setListPriceApplied(false); setPerfumePriceApplied(false); }}
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Precio especial transferencia/efectivo</span>
            <input
              name="transferPrice"
              type="number"
              min="0"
              step="0.01"
              value={specialInput}
              onChange={(event) => {
                const special = event.target.value;
                setSpecialInput(special);
                setPerfumePriceApplied(false);
                setListPriceApplied(false);
                if (calculatePriceEnabled && !product) {
                  try { const calculated = calculateListFromSpecial(special); setListInput(calculated.listText); setListPriceApplied(true); }
                  catch { /* Keep the last reviewed list value until a valid amount is entered. */ }
                }
              }}
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          {familySku ? <input type="hidden" name="cashPriceApproval" value="calculator" /> : null}
          {calculatePriceEnabled ? (
            <div className="grid gap-2 rounded-2xl border border-sf-border bg-sf-canvas px-4 py-3 md:col-span-2" aria-live="polite">
              <input type="hidden" name="perfumePricePolicy" value={perfumePriceApplied ? "applied" : "manual"} />
              <input type="hidden" name="listPriceCalculation" value={listPriceApplied ? "applied" : "manual"} />
              <input type="hidden" name="cashPriceApproval" value="calculator" />
              {proposedList ? <p className="text-sm">Especial ingresado: <strong>{adminMoney(proposedList.special)}</strong> · Lista calculada: <strong>{adminMoney(proposedList.list)}</strong>.</p> : <p className="text-sm">Ingresá un precio especial para calcular la lista.</p>}
              {calculationError ? <p role="alert" className="text-sm font-semibold">{calculationError}</p> : null}
              {perfumePolicyEligible ? <>
                <button type="button" disabled={!perfumeSuggestion || isSubmitting} onClick={() => {
                  if (!perfumeSuggestion) return;
                  setSpecialInput(perfumeSuggestion.specialText);
                  setListInput(perfumeSuggestion.listText);
                  setListPriceApplied(true);
                  setPerfumePriceApplied(true);
                }} className="justify-self-start inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:opacity-50">Calcular precio sugerido (+40%)</button>
                <p className="text-xs leading-5">Redondea el especial hacia arriba a $1.000. Revisá ambos importes antes de guardar.</p>
              </> : null}
              {product ? <>
                <p className="text-xs leading-5">{perfumePolicyEligible ? "Al cambiar el costo, los precios se recalculan con el 40%. Revisalos antes de guardar." : "La lista existente se conserva hasta aplicar el cálculo. Modificar el costo no cambia los precios."}</p>
                <button type="button" disabled={!proposedList || isSubmitting} onClick={() => {
                  if (proposedList) { setListInput(proposedList.listText); setListPriceApplied(true); setPerfumePriceApplied(false); }
                }} className="justify-self-start inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:opacity-50">Aplicar precio de lista</button>
              </> : null}
              {listPriceApplied ? <p role="status" className="text-sm">Cálculo aplicado al formulario. Revisá los importes antes de guardar.</p> : null}
            </div>
          ) : null}

          <div className="grid gap-2 rounded-2xl border border-sf-border bg-sf-canvas px-4 py-3">
            <span className="text-sm font-semibold">
              Stock actual
            </span>
            <span className="font-semibold">{product?.stock ?? 0}</span>
            <span className="text-xs leading-5 text-sf-muted">
              {product
                ? "El saldo se modifica mediante un ajuste auditable."
                : "El producto se creará con stock inicial 0."}
            </span>
            {product ? (
              <Link
                href={`/admin/inventario?product=${product.id}`}
                className="text-xs font-semibold text-sf-olive underline-offset-4 hover:underline"
              >
                Ver movimientos
              </Link>
            ) : null}
          </div>

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Costo</span>
            <input
              name="cost"
              type="number"
              min="0"
              step="0.01"
              value={costInput}
              onChange={(event) => changeCost(event.target.value)}
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold">SKU</span>
            <input
              name="sku"
              readOnly={familySku}
              defaultValue={product?.sku ?? ""}
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Marca</span>
            <input
              name="brand"
              defaultValue={getAttribute(product, PRODUCT_ATTRIBUTE_NAMES.brand)}
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Tipo</span>
            <input
              name="type"
              list="mate-product-types"
              value={pricingType}
              onChange={(event) => { setPricingType(event.target.value); setPerfumePriceApplied(false); }}
              placeholder="Ej: Mate, Termo, Bombilla"
              className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
            />
            <datalist id="mate-product-types">
              {MATE_PRODUCT_TYPES.map((type) => (
                <option key={type} value={type} />
              ))}
            </datalist>
          </label>

          {catalogAttributeFields.length > 0 ? (
            <section
              key={selectedCategory?.slug}
              className="grid min-w-0 gap-5 rounded-2xl border border-sf-border/80 bg-sf-canvas p-4 md:col-span-2 md:grid-cols-2"
            >
              <div className="min-w-0 md:col-span-2">
                <h2 className="break-words text-xl font-semibold">
                  {selectedCategory?.slug === "perfumes"
                    ? "Características del perfume"
                    : selectedCategory?.slug === "accesorios-materos"
                      ? "Características del accesorio"
                      : "Características del mate"}
                </h2>
                <p className="mt-1 text-sm text-sf-muted">Alimentan los filtros públicos.</p>
              </div>
              {catalogAttributeFields.map((field) => (
                <CatalogAttributeControl
                  key={field.key}
                  field={field}
                  product={product}
                />
              ))}
            </section>
          ) : null}

          {/* Owner request 11/12/2026: the chips of the Mates-section cards, one box each. */}
          {isMateroSubcategory(selectedCategory?.slug ?? "") ? (
            <section key={selectedCategory?.slug} className="grid min-w-0 gap-3 rounded-2xl border border-sf-border/80 bg-sf-canvas p-4 md:col-span-2">
              <input type="hidden" name={CARD_FEATURE_MARKER} value="1" />
              <div className="min-w-0">
                <h2 className="break-words text-xl font-semibold">Características de la ficha</h2>
                <p className="mt-1 text-sm text-sf-muted">{familySku ? "Se ven en la tienda y se aplican a toda la familia." : "Se ven en la tienda, en este orden."}</p>
              </div>
              <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4">
                {Array.from({ length: CARD_FEATURE_LIMIT }, (_, index) => (
                  <input
                    key={index}
                    name={CARD_FEATURE_INPUT}
                    aria-label={`Característica ${index + 1}`}
                    defaultValue={cardFeatures[index] ?? ""}
                    maxLength={CARD_FEATURE_MAX_LENGTH}
                    placeholder={["Ej: 1 L", "Ej: Acero inoxidable", "", ""][index]}
                    className="min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-surface px-3 py-2 font-normal outline-none transition focus:border-sf-olive"
                  />
                ))}
              </div>
            </section>
          ) : null}

          <label className="flex min-h-11 items-center gap-3 rounded-xl border border-sf-border bg-sf-canvas px-3 py-2">
            <input
              name="featured"
              type="checkbox"
              defaultChecked={product?.featured ?? false}
            />
            <span className="text-sm font-semibold">Destacado</span>
          </label>

          </> : null}
        </fieldset>
        </ProductFormFields>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button
            type="submit"
            disabled={isOptimizingImage || isSubmitting || actionState.retryMode === "reload"}
            aria-disabled={isOptimizingImage || isSubmitting || actionState.retryMode === "reload"}
            className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isOptimizingImage
              ? "Optimizando imágenes..."
              : isSubmitting
                ? pendingImages.length > 0
                  ? "Subiendo imágenes..."
                  : "Guardando..."
                : actionState.retryMode === "retry" ? "Reintentar guardado" : submitLabel}
          </button>
          <Link
            href="/admin/productos"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40"
          >
            Cancelar
          </Link>
        </div>
        {/* A fresh key per save re-announces the same success text; hiding it while saving shows that a new save ran. */}
        {actionState.message && !isSubmitting ? (
          <p
            key={actionState.submissionId ?? actionState.status}
            role={actionState.status === "error" ? "alert" : "status"}
            className={`mt-4 text-sm font-semibold ${
              actionState.status === "error" ? "text-sf-danger" : "text-sf-success"
            }`}
          >
            {actionState.message}
          </p>
        ) : null}
        {actionState.retryMode === "reload" ? (
          <button type="button" onClick={() => window.location.reload()} className="mt-3 text-sm font-semibold text-sf-olive underline">
            Recargar producto
          </button>
        ) : null}
      </form>
    </>
  );
}

