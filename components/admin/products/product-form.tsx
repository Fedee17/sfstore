"use client";
import { UnsavedChangesGuard } from "@/components/admin/unsaved-changes-guard";
import { adminMoney } from "@/lib/admin/money";

import { MAX_UPLOAD_FILE_BYTES, assertUploadFormData, UploadLimitError } from "@/lib/uploads/limits";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Fragment,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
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
import { adminUi } from "@/components/admin/admin-ui";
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
import { SheetRow } from "../product-sheet/sheet-row";
import { changedRows, describeChanges, priceSummary, storeSummary } from "../product-sheet/sheet-text";
import { PriceCalculatorPreview } from "./price-calculator-preview";
import { cashSaving, installmentText } from "./price-preview-model";

type ProductFormProps = {
  action: (
    previousState: ProductFormActionState,
    formData: FormData,
  ) => Promise<ProductFormActionState>;
  categories: AdminCategory[];
  product?: AdminProduct;
  submitLabel: string;
  connector?: "cc" | "lightning";
  /** Historical identities: the sheet is only read. */
  readOnly?: boolean;
  /** «Ajustar stock», from the page (the stock rule lives there). */
  stockActions?: ReactNode;
};

const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
const INITIAL_ACTION_STATE: ProductFormActionState = {
  status: "idle",
  message: "",
};
const INITIAL_IMAGE_ACTION_STATE: ProductImageActionState = {
  status: "idle",
  message: "",
};
const label = "text-sm font-semibold";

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

/** Text fields and ticked boxes of the form, to tell which rows changed. Files are not read. */
function readFormValues(form: HTMLFormElement) {
  const values: Record<string, string> = {};
  for (const [name, value] of new FormData(form)) {
    if (typeof value !== "string") continue;
    values[name] = name in values ? `${values[name]}\n${value}` : value;
  }
  return values;
}

/** A typed price in cents, or undefined while it is not a valid amount. */
function typedCents(value: string) {
  try { return value.trim() ? parseAdminMoneyCents(value) : undefined; } catch { return undefined; }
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

// Status chips: one tap, the chosen one marked. Plain radios, so a failed save restores them like any field.
function ProductStatusControl({ initialStatus }: { initialStatus: string }) {
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className={`mb-2 ${label}`}>Estado</legend>
      <div className="flex flex-wrap gap-2">
        {PRODUCT_STATUSES.map((productStatus) => (
          <label key={productStatus} className={`${adminUi.chip} cursor-pointer has-checked:border-sf-olive has-checked:bg-sf-olive-soft has-checked:text-sf-deep has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sf-olive`}>
            <input type="radio" name="status" value={productStatus} defaultChecked={productStatus === initialStatus} className="sr-only" />
            {productStatusLabel(productStatus)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// A family SKU is shown or hidden from its family page; a simple product, here.
function WebVisibleControl({ initialVisible }: { initialVisible: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="hidden" name="webVisibleManaged" value="true" />
      <input name="webVisible" type="checkbox" defaultChecked={initialVisible} className="size-5 accent-sf-olive" />
      <span className={label}>Visible en la web</span>
    </label>
  );
}

/** A button that asks first when the action cannot be undone. Not a submit: it never saves the product sheet. */
function ConfirmButton({ confirmMessage, pendingLabel, pending, onRun, disabled, className, children }: {
  confirmMessage?: string;
  pendingLabel: string;
  pending: boolean;
  onRun: () => void;
  disabled?: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <button type="button" disabled={disabled} className={className} onClick={() => {
      if (confirmMessage && !window.confirm(confirmMessage)) return;
      onRun();
    }}>
      {pending ? pendingLabel : children}
    </button>
  );
}

// The photo actions sit inside the product sheet's form, so they call their server actions directly instead of
// nesting forms. Same actions, same data and the same confirmation as before.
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

  function remove() {
    const data = new FormData();
    data.set("productId", productId);
    data.set("imageId", imageId);
    if (connector) data.set("connector", connector);
    startTransition(() => formAction(data));
  }

  return (
    <>
      <ConfirmButton
        pendingLabel="Eliminando..."
        pending={isPending}
        confirmMessage="¿Eliminar esta foto del producto? No se puede deshacer desde el admin."
        disabled={isPending || state.status === "success"}
        onRun={remove}
        className={`${adminUi.secondary} text-sf-danger`}
      >
        Eliminar
      </ConfirmButton>
      {state.message ? (
        <p role={state.status === "error" ? "alert" : "status"} className={`basis-full text-sm font-semibold ${state.status === "error" ? "text-sf-danger" : "text-sf-success"}`}>
          {state.message}
        </p>
      ) : null}
    </>
  );
}

function ProductImageGalleryAdmin({ product, connector }: { product: AdminProduct; connector?: "cc" | "lightning" }) {
  const images = getSortedImages(product);
  const returnTo = `/admin/productos/${connector ? `combo-${product.id}-${connector}` : product.id}/editar`;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isMoving, startMoving] = useTransition();
  const selectedIndex = images.findIndex((image) => image.id === selectedId);
  const selected = images[selectedIndex];

  function run(action: (data: FormData) => Promise<void>, imageId: string, direction?: "previous" | "next") {
    const data = new FormData();
    data.set("productId", product.id);
    data.set("imageId", imageId);
    if (connector) data.set("connector", connector);
    if (direction) data.set("direction", direction);
    data.set("slug", product.slug);
    data.set("returnTo", returnTo);
    startMoving(async () => { await action(data); });
  }

  return (
    <div className="grid min-w-0 gap-3">
      <h3 className="sr-only">Imágenes actuales</h3>
      {images.length > 0 ? (
        <ul className="grid min-w-0 grid-cols-3 gap-3 sm:grid-cols-5">
          {images.map((image) => (
            <li key={image.id} className="min-w-0">
              <button
                type="button"
                aria-pressed={image.id === selectedId}
                aria-label={`${image.is_primary ? "Foto principal" : "Foto"}: ${image.alt ?? product.name}`}
                onClick={() => setSelectedId((current) => current === image.id ? null : image.id)}
                className="relative block aspect-square w-full overflow-hidden rounded-xl border border-sf-border bg-sf-surface aria-pressed:border-sf-olive aria-pressed:outline-2 aria-pressed:outline-sf-olive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"
              >
                <Image src={image.url} alt="" fill unoptimized sizes="(min-width: 640px) 160px, 33vw" className="object-cover" />
                {image.is_primary ? <span className={`absolute left-1.5 top-1.5 ${adminUi.tag} bg-sf-olive-soft text-sf-deep`}>Principal</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {selected ? (
        <div role="group" aria-label="Foto elegida" className="flex flex-wrap gap-2">
          {selected.is_primary ? (
            <p className="basis-full text-sm text-sf-muted">Es la que se ve en el catálogo.</p>
          ) : (
            <button type="button" disabled={isMoving} onClick={() => run(setPrimaryProductImage, selected.id)} className={adminUi.secondary}>Hacer principal</button>
          )}
          {selectedIndex > 0 ? <button type="button" disabled={isMoving} onClick={() => run(moveProductImage, selected.id, "previous")} className={adminUi.secondary}>Mover antes</button> : null}
          {selectedIndex < images.length - 1 ? <button type="button" disabled={isMoving} onClick={() => run(moveProductImage, selected.id, "next")} className={adminUi.secondary}>Mover después</button> : null}
          <DeleteProductImageForm key={selected.id} productId={product.id} imageId={selected.id} connector={connector} />
        </div>
      ) : null}
    </div>
  );
}

export function ProductForm({
  action,
  categories,
  product,
  submitLabel,
  connector,
  readOnly = false,
  stockActions,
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
    catch (error) { calculationError = error instanceof Error ? error.message : "Revisá el contado."; }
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
  // The form as it was before the first edit and as it is now: the save bar names the rows that differ.
  const [initialValues, setInitialValues] = useState<Record<string, string> | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string> | null>(null);
  const [discardCount, setDiscardCount] = useState(0);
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
        if (element instanceof HTMLInputElement && (element.type === "checkbox" || element.type === "radio")) {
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
    // What was just saved is the new starting point of the save bar.
    if (formRef.current) {
      const saved = readFormValues(formRef.current);
      setInitialValues(saved);
      setFormValues(saved);
    }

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
      setImageStatus("");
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

      if ([...pendingImages.map(image=>image.file), ...optimizedFiles].reduce((sum,file)=>sum+file.size,0)>MAX_UPLOAD_FILE_BYTES) throw new Error("Son demasiadas fotos juntas. Guardá y seguí con las demás.");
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

      // Owner decision pending (#5 of the sheet review): the last batch size stays as today.
      setImageStatus(`Último lote: ${formatFileSize(originalSize)} -> ${formatFileSize(optimizedSize)}.`);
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

  // First touch of the form: keep how it was, so the save bar can name what changed.
  function rememberStart() {
    if (initialValues || !formRef.current || isSubmitting) return;
    const values = readFormValues(formRef.current);
    setInitialValues(values);
    setFormValues(values);
  }

  function discardChanges() {
    formRef.current?.reset();
    setCostInput(String(product?.cost ?? ""));
    setSpecialInput(chargedCash);
    setListInput(String(product?.price ?? 0));
    setListPriceApplied(false);
    setPerfumePriceApplied(false);
    setPricingType(getAttribute(product, PRODUCT_ATTRIBUTE_NAMES.type));
    setPricingName(product?.name ?? "");
    setSelectedCategoryId(product?.category_id ?? "");
    for (const image of pendingImages) {
      URL.revokeObjectURL(image.previewUrl);
      previewUrlsRef.current.delete(image.previewUrl);
    }
    setPendingImages([]);
    syncPendingFiles([]);
    setImageStatus("");
    setInitialValues(null);
    setFormValues(null);
    // A fresh guard: discarded edits no longer warn when leaving.
    setDiscardCount((count) => count + 1);
  }

  const listCents = typedCents(listInput);
  const cashCents = typedCents(specialInput);
  const saving = listCents !== undefined && cashCents !== undefined ? cashSaving(listCents, cashCents) : undefined;
  const perfumeDiffers = !perfumeSuggestion || typedCents(perfumeSuggestion.specialText) !== cashCents || typedCents(perfumeSuggestion.listText) !== listCents;
  const listDiffers = proposedList ? typedCents(proposedList.listText) !== listCents : false;
  const value = (name: string, fallback: string) => formValues ? formValues[name] ?? "" : fallback;
  const checked = (name: string, fallback: boolean) => formValues ? name in formValues : fallback;
  const images = getSortedImages(product);
  const changeList = product ? describeChanges({
    prices: calculatePriceEnabled || familySku ? [
      { label: "Contado", from: chargedCash, to: specialInput },
      ...(familySku ? [] : [{ label: "Precio de lista", from: String(product.price), to: listInput }]),
      { label: "Costo", from: String(product.cost ?? ""), to: costInput },
    ] : [],
    rows: [
      ...(initialValues && formValues ? changedRows(initialValues, formValues) : []),
      ...(pendingImages.length > 0 ? [`Fotos: ${pendingImages.length} nueva${pendingImages.length === 1 ? "" : "s"}`] : []),
    ],
  }) : [];
  const showSaveBar = !readOnly && (!product || Boolean(connector) || changeList.length > 0 || Boolean(actionState.message) || isSubmitting);

  const costField = (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor="sheet-cost" className={label}>{calculatePriceEnabled ? "¿Cuánto te costó?" : "Costo"}</label>
      <input
        id="sheet-cost"
        name="cost"
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        value={costInput}
        onChange={(event) => changeCost(event.target.value)}
        className={adminUi.field}
      />
      {perfumePolicyEligible && perfumeDiffers ? (
        <button type="button" disabled={!perfumeSuggestion || isSubmitting} onClick={() => {
          if (!perfumeSuggestion) return;
          setSpecialInput(perfumeSuggestion.specialText);
          setListInput(perfumeSuggestion.listText);
          setListPriceApplied(true);
          setPerfumePriceApplied(true);
        }} className={`justify-self-start text-left text-sm ${adminUi.link}`}>Usar costo + 40 %{perfumeSuggestion ? `: ${adminMoney(perfumeSuggestion.special)}` : ""}</button>
      ) : null}
    </div>
  );

  const priceFields = (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <div className="grid min-w-0 content-start gap-1.5">
        <label htmlFor="sheet-cash" className={label}>Contado</label>
        <input
          id="sheet-cash"
          name="transferPrice"
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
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
          className={adminUi.field}
        />
        {calculationError ? <p role="alert" className="text-sm font-semibold text-sf-danger">{calculationError}</p> : null}
        {cashCents !== undefined && listCents !== undefined && cashCents > listCents ? <p role="alert" className="text-sm font-semibold text-sf-danger">El contado supera al precio de lista.</p> : null}
        {saving ? <p className="text-sm text-sf-muted">Ahorrás {adminMoney(Number(saving.cents) / 100)} ({saving.percentage.toLocaleString("es-AR")}%)</p> : null}
      </div>
      <div className="grid min-w-0 content-start gap-1.5">
        <label htmlFor="sheet-list" className={label}>Precio de lista</label>
        <input
          id="sheet-list"
          name="price"
          readOnly={familySku}
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          required
          value={listInput}
          onChange={(event) => { setListInput(event.target.value); setListPriceApplied(false); setPerfumePriceApplied(false); }}
          className={`${adminUi.field} read-only:bg-sf-canvas`}
        />
        {listCents !== undefined && listCents > BigInt(0) ? <p className="text-sm text-sf-muted">En cuotas: {installmentText(listCents)}</p> : null}
        {familySku && product?.family_id ? <Link href={`/admin/productos/familias/${product.family_id}`} className={`justify-self-start text-sm ${adminUi.link}`}>Cambiarlo en la familia</Link> : null}
        {/* Owner question still open on the list rule: the list follows the cash price only when asked. */}
        {product && calculatePriceEnabled && (!proposedList || listDiffers) && specialInput.trim() ? (
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            {proposedList ? <span className="text-sf-muted">Con este contado: {adminMoney(proposedList.list)}</span> : null}
            <button type="button" disabled={!proposedList || isSubmitting} onClick={() => {
              if (proposedList) { setListInput(proposedList.listText); setListPriceApplied(true); setPerfumePriceApplied(false); }
            }} className={adminUi.link}>Aplicar precio de lista</button>
          </p>
        ) : null}
      </div>
    </div>
  );

  const priceRow = !connector ? (
    <SheetRow label="Precio" summary={priceSummary({ cash: specialInput, list: listInput, cost: costInput })} open={!product}>
      {calculatePriceEnabled ? (
        // Approved calculator (Codex, 26/11/2026). «Usar estos precios» only fills Contado and Precio de lista;
        // saving the product stays the separate submit button.
        <PriceCalculatorPreview purchase={costInput} onPurchaseChange={changeCost} cost={costField}
          prices={{ list: listInput, cash: specialInput }}
          current={product ? {
            list: parseAdminMoneyCents(String(product.price)),
            cash: parseAdminMoneyCents(chargedCash),
          } : undefined}
          onApply={prices => { setListInput(prices.list); setSpecialInput(prices.cash); setListPriceApplied(false); setPerfumePriceApplied(false); }}
          onKeep={() => { setListInput(String(product?.price ?? 0)); setSpecialInput(chargedCash); setListPriceApplied(false); setPerfumePriceApplied(false); }}
        >
          {priceFields}
        </PriceCalculatorPreview>
      ) : (
        <div className="grid min-w-0 gap-4">
          <div className="sm:max-w-[50%] sm:pr-2">{costField}</div>
          {priceFields}
        </div>
      )}
    </SheetRow>
  ) : null;

  const stock = product?.stock ?? 0;
  const stockRow = !connector ? (
    product ? (
      <SheetRow label="Stock" summary={`${stock} ${stock === 1 ? "unidad" : "unidades"}`}>
        <div className="flex flex-wrap gap-2">
          {stockActions}
          <Link href={`/admin/inventario?view=movements&product=${encodeURIComponent(product.id)}`} className={adminUi.secondary}>Ver movimientos</Link>
        </div>
      </SheetRow>
    ) : (
      <SheetRow label="Stock" summary="Empieza en 0">
        <Link href="/admin/compras/nueva" className={`justify-self-start ${adminUi.link}`}>Cargar una compra</Link>
      </SheetRow>
    )
  ) : null;

  const storeRow = !connector ? (
    <SheetRow label="En la tienda" summary={storeSummary({
      status: productStatusLabel(value("status", product?.status ?? "draft")),
      visible: familySku ? product?.web_visible === true : checked("webVisible", product?.web_visible ?? true),
      featured: checked("featured", product?.featured ?? false),
    })}>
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
      {familySku && product?.family_id ? <Link href={`/admin/productos/familias/${product.family_id}`} className={`justify-self-start text-sm ${adminUi.link}`}>Abrir la familia</Link> : null}
      <label className="flex min-h-11 items-center gap-3">
        <input
          name="featured"
          type="checkbox"
          defaultChecked={product?.featured ?? false}
          className="size-5 accent-sf-olive"
        />
        <span className={label}>Destacado</span>
      </label>
    </SheetRow>
  ) : null;

  const photoRow = (
    <SheetRow label="Fotos" open={Boolean(connector)} summary={<>
      {images.length > 0 ? `${images.length} foto${images.length === 1 ? "" : "s"}` : product ? "Sin fotos" : "Agregalas acá"}
      {pendingImages.length > 0 ? <> · {pendingImages.length} imagen{pendingImages.length === 1 ? "" : "es"} seleccionada{pendingImages.length === 1 ? "" : "s"}</> : null}
    </>}>
      {product ? <ProductImageGalleryAdmin product={product} connector={connector} /> : null}
      <div className="grid min-w-0 gap-3">
        {pendingImages.length > 0 ? <h3 className="sr-only">Nuevas imágenes</h3> : null}
        <ul className="grid min-w-0 grid-cols-3 gap-3 sm:grid-cols-5">
          {pendingImages.map((image, index) => (
            <li key={image.id} className="grid min-w-0 content-start gap-1.5">
              <div className="relative aspect-square overflow-hidden rounded-xl border border-sf-border bg-sf-surface">
                <Image src={image.previewUrl} alt={`Foto nueva ${index + 1}`} fill unoptimized sizes="(min-width: 640px) 160px, 33vw" className="object-cover" />
                <span className={`absolute left-1.5 top-1.5 ${adminUi.tag} bg-sf-surface text-sf-heading`}>Nueva</span>
              </div>
              <p className="truncate text-xs text-sf-muted" title={image.file.name}>{image.file.name}</p>
              <button
                type="button"
                onClick={() => removePendingImage(image.id)}
                className={`${adminUi.secondary} text-sf-danger`}
              >
                Quitar
              </button>
            </li>
          ))}
          <li className="min-w-0">
            <label className="grid aspect-square w-full cursor-pointer place-items-center rounded-xl border border-dashed border-sf-border bg-sf-surface text-sm font-semibold text-sf-olive transition-colors hover:border-sf-olive/50 has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sf-olive motion-reduce:transition-none">
              <input
                ref={imageInputRef}
                name="productImages"
                type="file"
                accept={PRODUCT_IMAGE_ACCEPT}
                multiple
                disabled={isOptimizingImage}
                onChange={handleProductImagesChange}
                className="sr-only"
              />
              {isOptimizingImage ? "Preparando…" : "Agregar"}
            </label>
          </li>
        </ul>
        {imageStatus ? (
          <p role="status" aria-live="polite" aria-atomic="true" className="text-sm text-sf-muted">
            {imageStatus}
          </p>
        ) : null}
      </div>
    </SheetRow>
  );

  const nameRow = !connector ? (
    <SheetRow label="Nombre y categoría" open={!product} summary={[value("name", product?.name ?? ""), selectedCategory?.name ?? "Sin categoría"].filter(Boolean).join(" · ")}>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 content-start gap-1.5">
          <label htmlFor="sheet-name" className={label}>Nombre</label>
          <input
            id="sheet-name"
            name="name"
            onChange={(event) => { setPricingName(event.target.value); setPerfumePriceApplied(false); }}
            required
            defaultValue={product?.name ?? ""}
            className={adminUi.field}
          />
        </div>
        <div className="grid min-w-0 content-start gap-1.5">
          <label htmlFor="sheet-category" className={label}>Categoría</label>
          <select
            id="sheet-category"
            name="categoryId"
            required
            value={selectedCategoryId}
            onChange={(event) => { setSelectedCategoryId(event.target.value); setPerfumePriceApplied(false); }}
            className={adminUi.field}
          >
            <option value="">Elegir categoría</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </SheetRow>
  ) : null;

  const brand = value("brand", getAttribute(product, PRODUCT_ATTRIBUTE_NAMES.brand));
  const featuresRow = !connector ? (
    <SheetRow label="Características" summary={[brand, pricingType].filter(Boolean).join(" · ") || "Sin cargar"}>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 content-start gap-1.5">
          <label htmlFor="sheet-brand" className={label}>Marca</label>
          <input
            id="sheet-brand"
            name="brand"
            defaultValue={getAttribute(product, PRODUCT_ATTRIBUTE_NAMES.brand)}
            className={adminUi.field}
          />
        </div>
        <div className="grid min-w-0 content-start gap-1.5">
          <label htmlFor="sheet-type" className={label}>Tipo</label>
          <input
            id="sheet-type"
            name="type"
            list="mate-product-types"
            value={pricingType}
            onChange={(event) => { setPricingType(event.target.value); setPerfumePriceApplied(false); }}
            placeholder="Ej: Mate, Termo, Bombilla"
            className={adminUi.field}
          />
          <datalist id="mate-product-types">
            {MATE_PRODUCT_TYPES.map((type) => (
              <option key={type} value={type} />
            ))}
          </datalist>
        </div>
      </div>

      {catalogAttributeFields.length > 0 ? (
        <section
          key={selectedCategory?.slug}
          className="grid min-w-0 gap-4 border-t border-sf-border pt-4 sm:grid-cols-2"
        >
          <h3 className={`${label} sm:col-span-2`}>
            {selectedCategory?.slug === "perfumes"
              ? "Características del perfume"
              : selectedCategory?.slug === "accesorios-materos"
                ? "Características del accesorio"
                : "Características del mate"}
          </h3>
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
        <section key={selectedCategory?.slug} className="grid min-w-0 gap-3 border-t border-sf-border pt-4">
          <input type="hidden" name={CARD_FEATURE_MARKER} value="1" />
          <h3 className={label}>Características de la ficha{familySku ? <span className="font-normal text-sf-muted"> · para toda la familia</span> : null}</h3>
          <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4">
            {Array.from({ length: CARD_FEATURE_LIMIT }, (_, index) => (
              <input
                key={index}
                name={CARD_FEATURE_INPUT}
                aria-label={`Característica ${index + 1}`}
                defaultValue={cardFeatures[index] ?? ""}
                maxLength={CARD_FEATURE_MAX_LENGTH}
                placeholder={["Ej: 1 L", "Ej: Acero inoxidable", "", ""][index]}
                className={adminUi.field}
              />
            ))}
          </div>
        </section>
      ) : null}
    </SheetRow>
  ) : null;

  const shortDescription = value("shortDescription", product?.short_description ?? "");
  const descriptionRow = !connector ? (
    <SheetRow label="Descripción" summary={shortDescription || "Se escribe sola si queda vacía"}>
      <div className="grid min-w-0 gap-1.5">
        <label htmlFor="sheet-short-description" className={label}>Descripción corta</label>
        <input
          id="sheet-short-description"
          name="shortDescription"
          defaultValue={product?.short_description ?? ""}
          placeholder="Vacía: se genera automáticamente"
          className={adminUi.field}
        />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <label htmlFor="sheet-description" className={label}>Descripción</label>
        <textarea
          id="sheet-description"
          name="description"
          defaultValue={product?.description ?? ""}
          placeholder="Vacía: se genera una descripción comercial editable"
          rows={5}
          className={`${adminUi.field} py-2`}
        />
      </div>
    </SheetRow>
  ) : null;

  const codeRow = !connector ? (
    <SheetRow label="Código y dirección web" summary={[value("sku", product?.sku ?? "") || "Sin código", `/producto/${value("slug", product?.slug ?? "") || "…"}`].join(" · ")}>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 content-start gap-1.5">
          <label htmlFor="sheet-sku" className={label}>Código</label>
          <input
            id="sheet-sku"
            name="sku"
            readOnly={familySku}
            defaultValue={product?.sku ?? ""}
            className={`${adminUi.field} read-only:bg-sf-canvas`}
          />
        </div>
        <div className="grid min-w-0 content-start gap-1.5">
          <label htmlFor="sheet-slug" className={label}>Dirección web</label>
          <div className="flex min-w-0 items-center gap-1 text-sf-muted">
            <span aria-hidden="true">/producto/</span>
            <input
              id="sheet-slug"
              name="slug"
              defaultValue={product?.slug ?? ""}
              placeholder="Se arma con el nombre"
              className={adminUi.field}
            />
          </div>
        </div>
      </div>
    </SheetRow>
  ) : null;

  const rows: [string, ReactNode][] = connector
    ? [["photos", photoRow]]
    : product
      ? [["price", priceRow], ["stock", stockRow], ["store", storeRow], ["photos", photoRow], ["name", nameRow], ["features", featuresRow], ["description", descriptionRow], ["code", codeRow]]
      : [["name", nameRow], ["price", priceRow], ["store", storeRow], ["photos", photoRow], ["features", featuresRow], ["description", descriptionRow], ["code", codeRow], ["stock", stockRow]];

  return (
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
      onPointerDownCapture={rememberStart}
      onKeyDownCapture={rememberStart}
      onFocusCapture={rememberStart}
      onChange={() => { if (initialValues && formRef.current && !isSubmitting) setFormValues(readFormValues(formRef.current)); }}
      // A required field inside a closed row opens it so the browser can show the error.
      onInvalidCapture={(event) => { (event.target as HTMLElement).closest("details")?.setAttribute("open", ""); }}
      className={`mt-6 ${showSaveBar ? "pb-36 sm:pb-24" : ""}`}
    >
      <Fragment key={discardCount}>
        <UnsavedChangesGuard savedRevision={actionState.status === "success" ? actionState.submissionId : undefined} />
      </Fragment>
      {product ? <input type="hidden" name="productId" value={product.id} /> : null}
      {connector ? <input type="hidden" name="connector" value={connector} /> : null}
      <fieldset disabled={isSubmitting || actionState.retryMode === "retry" || actionState.retryMode === "reload" || readOnly} className="min-w-0 border-t border-sf-border">
        <legend className="sr-only">{product?.name ?? "Producto nuevo"}</legend>
        {familySku ? <input type="hidden" name="cashPriceApproval" value="calculator" /> : null}
        {calculatePriceEnabled ? (
          <>
            <input type="hidden" name="perfumePricePolicy" value={perfumePriceApplied ? "applied" : "manual"} />
            <input type="hidden" name="listPriceCalculation" value={listPriceApplied ? "applied" : "manual"} />
            <input type="hidden" name="cashPriceApproval" value="calculator" />
          </>
        ) : null}
        {rows.map(([key, row]) => <Fragment key={key}>{row}</Fragment>)}
      </fieldset>

      {showSaveBar ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-sf-border bg-sf-surface shadow-sf-lift">
          <div className="mx-auto flex max-w-[1000px] flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="grid min-w-0 gap-0.5 text-sm">
              {/* A fresh key per save re-announces the same success text; hiding it while saving shows that a new save ran. */}
              {actionState.message && !isSubmitting ? (
                <p
                  key={actionState.submissionId ?? actionState.status}
                  role={actionState.status === "error" ? "alert" : "status"}
                  className={`font-semibold ${
                    actionState.status === "error" ? "text-sf-danger" : "text-sf-success"
                  }`}
                >
                  {actionState.message}
                </p>
              ) : null}
              {changeList.length > 0 ? <p className="line-clamp-2">{changeList.join(" · ")}</p> : null}
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 sm:flex-nowrap">
              {!product ? (
                <Link href="/admin/productos" className={adminUi.secondary}>Cancelar</Link>
              ) : changeList.length > 0 && !isSubmitting && actionState.retryMode !== "retry" ? (
                <button type="button" onClick={discardChanges} className={adminUi.secondary}>Descartar</button>
              ) : null}
              {actionState.retryMode === "reload" ? (
                <button type="button" onClick={() => window.location.reload()} className={adminUi.secondary}>
                  Recargar producto
                </button>
              ) : null}
              <button
                type="submit"
                disabled={isOptimizingImage || isSubmitting || actionState.retryMode === "reload"}
                aria-disabled={isOptimizingImage || isSubmitting || actionState.retryMode === "reload"}
                className={`grow sm:grow-0 ${adminUi.primary}`}
              >
                {isOptimizingImage
                  ? "Optimizando imágenes..."
                  : isSubmitting
                    ? pendingImages.length > 0
                      ? "Subiendo imágenes..."
                      : "Guardando..."
                    : actionState.retryMode === "retry" ? "Reintentar guardado" : submitLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
