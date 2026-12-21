"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState, useTransition, type FormEvent, type KeyboardEvent, type RefObject } from "react";

import {
  createPurchaseProductAction,
  createSupplierAction,
  savePurchaseDraftAction,
  type CreatePurchaseProductActionResult,
  type CreatePurchaseSupplierActionResult,
  type SavePurchaseDraftActionState,
} from "@/app/admin/compras/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { dangerNote, Facts, RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { UnsavedChangesGuard } from "@/components/admin/unsaved-changes-guard";
import { adminMoney, adminMoneyFromCents } from "@/lib/admin/money";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { parseMoneyInputCents } from "@/lib/money-input";
import { calculatePurchaseDraft } from "@/lib/purchases/calculation";
import { draftCostText, draftDateHint, draftLineProblem, draftSnapshotKey, guessDraftCategory, readDraftSnapshot, supplierSuggestions, validDraftQuantity, type DraftSnapshot } from "@/lib/purchases/draft-form";
import type { AdminCategory } from "@/services/admin";
import type { Purchase, PurchaseProduct } from "@/services/purchases";
import type { Supplier } from "@/services/suppliers";
import { fieldLabel, ProductPicker, productStatusText } from "./draft/product-picker";
import { NewProductForm, NewSupplierForm } from "./draft/quick-create";

type DraftSupplier = Pick<Supplier, "id" | "name" | "is_active">;
type DraftLine = { key: string; productId: string; query: string; quantity: string; cost: string };
/** A short line under the entry row ("entry") or inside the open line (its key). */
type Message = { at: string; text: string; bad?: boolean } | null;

const ENTRY = "entry";
const EMPTY_ENTRY = { productId: "", query: "", quantity: "1", cost: "" };
const IDLE: SavePurchaseDraftActionState = { status: "idle", message: "" };
const CONNECTION_PROBLEM = "No se pudo conectar. Lo cargado queda guardado en este navegador: recargá la página y probá de nuevo.";
const lineGrid = "grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_6.5rem_9.75rem_auto]";
const list = adminUi.list.replace("overflow-hidden ", "");
const warnTag = adminUi.tag + " ml-1.5 bg-sf-warning-soft text-sf-warning";
const plural = (count: number, one: string, many: string) => `${count.toLocaleString("es-AR")} ${count === 1 ? one : many}`;
const wholePesos = (cents: number) => adminMoney(Math.round(cents / 100));
const byName = <T extends { name: string }>(first: T, second: T) => first.name.localeCompare(second.name, "es");

function focusLater(ref: RefObject<HTMLInputElement | HTMLSelectElement | null>, select = false) {
  requestAnimationFrame(() => {
    ref.current?.focus();
    if (select && ref.current instanceof HTMLInputElement) ref.current.select();
  });
}

function openFolded(ref: RefObject<HTMLDivElement | null>, field: RefObject<HTMLInputElement | null>) {
  const details = ref.current?.querySelector("details");
  if (details) details.open = true;
  focusLater(field, true);
}

function onEnter(event: KeyboardEvent<HTMLInputElement>, next: () => void) {
  if (event.key !== "Enter") return;
  event.preventDefault();
  next();
}

function calculate(lines: DraftLine[], shipping: string) {
  return calculatePurchaseDraft({
    shippingCost: shipping.trim() || "0",
    lines: lines.map((line) => ({ productId: line.productId, quantity: Number(line.quantity), unitPurchaseCost: line.cost })),
  });
}

export function PurchaseDraftForm({ suppliers: initialSuppliers, products: initialProducts, categories, purchase, initialSupplierId = "", history = {} }: {
  suppliers: DraftSupplier[];
  products: PurchaseProduct[];
  categories: AdminCategory[];
  purchase?: Purchase;
  initialSupplierId?: string;
  /** Per supplier, products bought before (newest first): offered with the search empty. */
  history?: Record<string, string[]>;
}) {
  const [today] = useState(() => commercialDate(new Date().toISOString()));
  const [state, saveAction, saving] = useActionState(savePurchaseDraftAction, IDLE);
  const [creatingProduct, startCreatingProduct] = useTransition();
  const [creatingSupplier, startCreatingSupplier] = useTransition();

  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [supplierId, setSupplierId] = useState(purchase?.supplier_id ?? initialSupplierId);
  const [supplierFormOpen, setSupplierFormOpen] = useState(!initialSuppliers.some((supplier) => supplier.is_active));
  const [supplierNotice, setSupplierNotice] = useState<{ text: string; bad: boolean } | null>(null);
  const [supplierError, setSupplierError] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(purchase?.purchase_date ?? today);
  const [notes, setNotes] = useState(purchase?.notes ?? "");
  const [shipping, setShipping] = useState(purchase && Number(purchase.shipping_cost) > 0 ? draftCostText(purchase.shipping_cost) : "");
  const [products, setProducts] = useState(initialProducts);
  const [lines, setLines] = useState<DraftLine[]>(() => (purchase?.purchase_items ?? []).map((item) => ({
    key: item.id,
    productId: item.product_id,
    query: initialProducts.find((product) => product.id === item.product_id)?.name ?? item.product_name_snapshot,
    quantity: String(item.quantity),
    cost: draftCostText(item.unit_purchase_cost),
  })));
  const [entry, setEntry] = useState(EMPTY_ENTRY);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [creating, setCreating] = useState<{ at: string; name: string } | null>(null);
  const [createError, setCreateError] = useState("");
  const [saveProblem, setSaveProblem] = useState("");

  const supplierRef = useRef<HTMLSelectElement>(null);
  const entryQueryRef = useRef<HTMLInputElement>(null);
  const entryQtyRef = useRef<HTMLInputElement>(null);
  const entryCostRef = useRef<HTMLInputElement>(null);
  const editQueryRef = useRef<HTMLInputElement>(null);
  const editQtyRef = useRef<HTMLInputElement>(null);
  const editCostRef = useRef<HTMLInputElement>(null);
  const creatingRef = useRef<HTMLDivElement>(null);
  const shippingFold = useRef<HTMLDivElement>(null);
  const shippingRef = useRef<HTMLInputElement>(null);
  const dateFold = useRef<HTMLDivElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  // What is being loaded is kept in this browser while typing: a reload, a new version of the site or an expired
  // session bring it back instead of losing it (owner 21/12: «de un momento para el otro perdí todo»).
  const snapshotKey = draftSnapshotKey(purchase?.id);
  const snapshotBase = purchase?.updated_at ?? "";
  const [recovery, setRecovery] = useState<"checking" | "none" | "restored">("checking");
  useEffect(() => {
    let snapshot: DraftSnapshot | null = null;
    try { snapshot = readDraftSnapshot(localStorage.getItem(snapshotKey), snapshotBase, Date.now()); } catch {}
    /* eslint-disable react-hooks/set-state-in-effect -- localStorage only exists after hydration */
    if (!snapshot) { setRecovery("none"); return; }
    const kept = snapshot;
    setProducts((current) => [...current, ...kept.products.filter((product) => !current.some((candidate) => candidate.id === product.id)) as PurchaseProduct[]].sort(byName));
    if (!kept.supplierId || initialSuppliers.some((candidate) => candidate.id === kept.supplierId && candidate.is_active)) setSupplierId(kept.supplierId);
    setPurchaseDate(kept.purchaseDate || today);
    setNotes(kept.notes);
    setShipping(kept.shipping);
    setLines(kept.lines);
    setEntry(kept.entry);
    setRecovery("restored");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [snapshotKey, snapshotBase, initialSuppliers, today]);
  useEffect(() => {
    if (recovery === "checking") return;
    try {
      if (!lines.length && !entry.query.trim()) return localStorage.removeItem(snapshotKey);
      const used = new Set([...lines.map((line) => line.productId), entry.productId]);
      const snapshot: DraftSnapshot = { savedAt: Date.now(), base: snapshotBase, supplierId, purchaseDate, notes, shipping, lines, entry,
        products: products.filter((product) => used.has(product.id)).map(({ id, name, slug, sku, cost, status, category_id }) => ({ id, name, slug, sku, cost, status, category_id })) };
      localStorage.setItem(snapshotKey, JSON.stringify(snapshot));
    } catch {}
  }, [recovery, snapshotKey, snapshotBase, supplierId, purchaseDate, notes, shipping, lines, entry, products]);

  function startOver() {
    try { localStorage.removeItem(snapshotKey); } catch {}
    window.location.reload();
  }

  const preview = useMemo(() => {
    if (!lines.length) return { calculation: null, error: "" };
    try {
      return { calculation: calculate(lines, shipping), error: "" };
    } catch (error) {
      return { calculation: null, error: error instanceof Error ? error.message : "Datos incompletos." };
    }
  }, [lines, shipping]);
  const calculation = preview.calculation;
  const lineProblems = lines.map(draftLineProblem);
  const badLine = lineProblems.findIndex(Boolean);
  const shippingCents = parseMoneyInputCents(shipping.trim() || "0");
  const supplier = suppliers.find((candidate) => candidate.id === supplierId);
  const problem = !lines.length ? ""
    : !purchaseDate ? "Falta la fecha de compra."
    : badLine >= 0 ? `Renglón ${badLine + 1}: ${lineProblems[badLine].toLowerCase()}.`
    : shippingCents === null ? "Envío: escribí un importe como 15000 o 15.000."
    : preview.error;
  const productOf = (id: string) => products.find((product) => product.id === id);
  const lineNumber = (productId: string, exceptKey?: string) => {
    const index = lines.findIndex((line) => line.productId === productId && line.key !== exceptKey);
    return index >= 0 ? index + 1 : null;
  };
  const suggestions = supplierSuggestions(products, history[supplierId], lines.map((line) => line.productId));
  const lastCategoryId = productOf(lines.at(-1)?.productId ?? "")?.category_id ?? "";
  const updateLine = (key: string, patch: Partial<DraftLine>) => setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  function pickEntry(product: PurchaseProduct, text?: string) {
    const used = lines.find((line) => line.productId === product.id);
    if (used) {
      setEntry(EMPTY_ENTRY);
      openRow(used.key, `${product.name} ya estaba cargado: corregí la cantidad en su renglón.`);
      return;
    }
    setEntry((current) => ({ ...current, productId: product.id, query: product.name, cost: current.productId === product.id ? current.cost : draftCostText(product.cost) }));
    setMessage({ at: ENTRY, text: text ?? (product.cost === null ? "Todavía no tiene costo cargado." : `Costo actual: ${adminMoney(Number(product.cost))}, puede tener envío sumado. Poné el de la factura.`) });
    focusLater(entryQtyRef, true);
  }

  /** Adds the entry row as a line; returns the new lines, or null after pointing at what is missing. */
  function addEntry() {
    const fail = (text: string, ref: RefObject<HTMLInputElement | null>) => {
      setMessage({ at: ENTRY, text, bad: true });
      focusLater(ref, true);
      return null;
    };
    if (!entry.productId) return fail(entry.query.trim() ? "Elegí el producto de la lista." : "Buscá el producto del renglón.", entryQueryRef);
    if (!validDraftQuantity(entry.quantity)) return fail("La cantidad tiene que ser un número entero, de 1 en adelante.", entryQtyRef);
    if (parseMoneyInputCents(entry.cost) === null) return fail("Escribí el costo, por ejemplo 15000. Si vino sin cargo, 0.", entryCostRef);
    const next = [...lines, { key: crypto.randomUUID(), productId: entry.productId, query: entry.query, quantity: entry.quantity.trim(), cost: entry.cost.trim() }];
    setLines(next);
    setEntry(EMPTY_ENTRY);
    setOpenKey(null);
    setMessage(null);
    focusLater(entryQueryRef);
    return next;
  }

  function openRow(key: string, text?: string) {
    setOpenKey(key);
    setCreating(null);
    setMessage(text ? { at: key, text } : null);
    focusLater(editQtyRef, true);
  }

  function closeRow() {
    setOpenKey(null);
    setMessage(null);
    focusLater(entryQueryRef);
  }

  function removeLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key));
    setOpenKey(null);
    setCreating(null);
    setMessage({ at: ENTRY, text: "Renglón quitado." });
    focusLater(entryQueryRef);
  }

  function pickForLine(line: DraftLine, product: PurchaseProduct, text?: string) {
    const other = lineNumber(product.id, line.key);
    if (other) {
      setMessage({ at: line.key, text: `Ese producto ya está en el renglón ${other}.`, bad: true });
      return;
    }
    updateLine(line.key, { productId: product.id, query: product.name, cost: line.productId === product.id ? line.cost : draftCostText(product.cost) });
    setMessage(text ? { at: line.key, text } : null);
    focusLater(editQtyRef, true);
  }

  function openCreate(at: string, name: string) {
    setCreating({ at, name });
    setCreateError("");
    setMessage(null);
  }

  function cancelCreate() {
    const at = creating?.at;
    setCreating(null);
    focusLater(at === ENTRY ? entryQueryRef : editQueryRef);
  }

  function submitProductCreate(values: { name: string; categoryId: string; sku: string }) {
    if (!creating || creatingProduct) return;
    const target = creating.at;
    setCreateError("");
    startCreatingProduct(async () => {
      const result = await createPurchaseProductAction({ ...values, purchaseId: purchase?.id }).catch((): CreatePurchaseProductActionResult => ({ status: "error", message: CONNECTION_PROBLEM }));
      if (!result.product) {
        setCreateError(result.message);
        return;
      }
      const product = result.product;
      setProducts((current) => (current.some((candidate) => candidate.id === product.id) ? current : [...current, product].sort(byName)));
      setCreating(null);
      const line = lines.find((candidate) => candidate.key === target);
      if (line) pickForLine(line, product, result.message);
      else pickEntry(product, result.message);
    });
  }

  function submitSupplierCreate(values: { name: string; notes: string }) {
    setSupplierError("");
    startCreatingSupplier(async () => {
      const result = await createSupplierAction(values).catch((): CreatePurchaseSupplierActionResult => ({ status: "error", message: CONNECTION_PROBLEM }));
      const created = result.supplier;
      if (!created) {
        setSupplierError(result.message);
        return;
      }
      setSuppliers((current) => (current.some((candidate) => candidate.id === created.id) ? current.map((candidate) => (candidate.id === created.id ? created : candidate)) : [...current, created].sort(byName)));
      if (created.is_active) setSupplierId(created.id);
      setSupplierFormOpen(false);
      setSupplierNotice({ text: result.message, bad: !created.is_active });
      focusLater(created.is_active ? entryQueryRef : supplierRef);
    });
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaveProblem("");
    if (!supplier || !supplier.is_active) {
      setSaveProblem(supplier ? "Ese proveedor está inactivo: elegí otro." : "Falta elegir el proveedor.");
      supplierRef.current?.focus();
      return;
    }
    if (creating) {
      setSaveProblem("Terminá de crear el producto o cancelalo.");
      creatingRef.current?.querySelector<HTMLElement>("input, select")?.focus();
      return;
    }
    let current = lines;
    if (entry.productId || entry.query.trim()) {
      const added = addEntry();
      if (!added) return;
      current = added;
    }
    if (!current.length) {
      setMessage({ at: ENTRY, text: "Buscá el producto del primer renglón.", bad: true });
      focusLater(entryQueryRef);
      return;
    }
    if (!purchaseDate) return openFolded(dateFold, dateRef);
    const bad = current.find((line) => draftLineProblem(line));
    if (bad) return openRow(bad.key);
    if (parseMoneyInputCents(shipping.trim() || "0") === null) return openFolded(shippingFold, shippingRef);
    try {
      calculate(current, shipping);
    } catch (error) {
      setSaveProblem(error instanceof Error ? error.message : "Revisá los importes.");
      return;
    }

    const data = new FormData();
    if (purchase) data.set("purchaseId", purchase.id);
    data.set("supplierId", supplierId);
    data.set("purchaseDate", purchaseDate);
    data.set("shippingCost", shipping.trim() || "0");
    data.set("notes", notes);
    for (const line of current) {
      data.append("productId", line.productId);
      data.append("quantity", line.quantity);
      data.append("unitPurchaseCost", line.cost);
    }
    startTransition(() => saveAction(data));
  }

  // Enter moves through the fields; it never sends the purchase by accident.
  function blockEnter(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
  }

  const creationFor = (at: string) => creating?.at === at ? <div ref={creatingRef}>
    <NewProductForm key={at + creating.name} initialName={creating.name} initialCategoryId={guessDraftCategory(creating.name, products, lastCategoryId, categories.map((category) => category.id))} categories={categories} pending={creatingProduct} serverError={createError} onCreate={submitProductCreate} onCancel={cancelCreate} />
  </div> : null;
  const messageFor = (at: string) => message?.at === at ? <p role="status" className={"mt-2 text-[.9375rem] " + (message.bad ? "font-semibold text-sf-danger" : "text-sf-muted")}>{message.text}</p> : null;

  return <form onSubmit={save} onKeyDown={blockEnter} className="mt-5">
    <UnsavedChangesGuard enabled={!saving} revision={JSON.stringify([supplierId, purchaseDate, notes, shipping, lines])} />
    {recovery === "restored" ? <p role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-sf-success-soft px-4 py-3 font-semibold text-sf-success">
      Recuperé lo que estabas cargando.
      <button type="button" onClick={startOver} className={adminUi.link + " font-semibold"}>Empezar de cero</button>
    </p> : null}

    <div className="flex flex-wrap items-end gap-x-4">
      <label className={fieldLabel + " min-w-[12rem] max-w-[420px] flex-1"}>Proveedor
        <select ref={supplierRef} value={supplierId} onChange={(event) => { setSupplierId(event.target.value); setSupplierNotice(null); if (event.target.value && !entry.query) focusLater(entryQueryRef); }} className={adminUi.field}>
          <option value="">Elegir proveedor</option>
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id} disabled={!supplier.is_active}>
              {supplier.name}{supplier.is_active ? "" : " (inactivo)"}
            </option>
          ))}
        </select>
      </label>
      <button type="button" aria-expanded={supplierFormOpen} aria-controls="compra-proveedor-nuevo" onClick={() => { setSupplierFormOpen(!supplierFormOpen); setSupplierError(""); }} className={adminUi.link}>Proveedor nuevo</button>
    </div>
    {supplier && !supplier.is_active ? <p role="alert" className={dangerNote + " mt-3"}>Este proveedor está inactivo. Elegí otro para poder guardar.</p> : null}
    {supplierNotice ? <p role="status" className={"mt-2 text-[.9375rem] " + (supplierNotice.bad ? "font-semibold text-sf-danger" : "text-sf-muted")}>{supplierNotice.text}</p> : null}
    {supplierFormOpen ? <NewSupplierForm id="compra-proveedor-nuevo" pending={creatingSupplier} serverError={supplierError} onCreate={submitSupplierCreate} onCancel={() => { setSupplierFormOpen(false); supplierRef.current?.focus(); }} /> : null}

    <div className="mt-7">
      <div className={lineGrid}>
        <div className="col-span-full sm:col-span-1">
          <ProductPicker id="compra-producto" query={entry.query} chosen={Boolean(entry.productId)} products={products} suggestions={suggestions} suggestionsTitle={supplier ? `Le compraste antes a ${supplier.name}` : ""} usedAt={(id) => lineNumber(id)} inputRef={entryQueryRef}
            onType={(query) => { setEntry((current) => ({ ...current, query, productId: "", cost: current.productId ? "" : current.cost })); setMessage(null); }}
            onPick={(product) => pickEntry(product)} onCreate={(name) => openCreate(ENTRY, name)} onChosenEnter={() => focusLater(entryQtyRef, true)} />
        </div>
        <label className={fieldLabel}>Cantidad<input ref={entryQtyRef} inputMode="numeric" autoComplete="off" enterKeyHint="next" value={entry.quantity} onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setEntry((current) => ({ ...current, quantity: event.target.value }))} onKeyDown={(event) => onEnter(event, () => focusLater(entryCostRef, true))} className={adminUi.field + " tabular-nums"} /></label>
        <label className={fieldLabel}>Costo unitario<input ref={entryCostRef} inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder="$" value={entry.cost} onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setEntry((current) => ({ ...current, cost: event.target.value }))} onKeyDown={(event) => onEnter(event, () => { addEntry(); })} className={adminUi.field + " tabular-nums"} /></label>
        <button type="button" onClick={addEntry} className={adminUi.secondary}>Agregar</button>
      </div>
      {messageFor(ENTRY)}
      {creationFor(ENTRY)}
    </div>

    <ul aria-label="Renglones de la compra" className={list + " mt-4"}>
      {lines.length ? [...lines].reverse().map((line) => {
        const index = lines.indexOf(line);
        const open = line.key === openKey;
        const product = productOf(line.productId);
        const result = calculation?.lines[index];
        const unitCents = parseMoneyInputCents(line.cost);
        const lineProblem = lineProblems[index];
        const status = product ? productStatusText(product) : "";
        return <li key={line.key} className={rowItem}>
          <button type="button" aria-expanded={open} onClick={() => (open ? closeRow() : openRow(line.key))} className={rowClass}>
            <span className="w-6 shrink-0 text-right text-sf-muted tabular-nums">{index + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold wrap-anywhere">{product?.name ?? (line.query || "Sin producto")}</span>
              <span className="block text-[.9375rem] text-sf-muted tabular-nums">
                {lineProblem ? <span className="font-semibold text-sf-danger">{lineProblem}</span> : <>
                  {Number(line.quantity).toLocaleString("es-AR")} × {adminMoneyFromCents(Number(unitCents))}
                  {result && calculation.shippingCostCents > 0 ? ` · ${wholePesos(result.effectiveUnitCostCents)} c/u con envío` : ""}
                </>}
                {!lineProblem && unitCents === BigInt(0) ? <span className={warnTag}>Costo $ 0</span> : null}
                {status ? <span className={warnTag}>{status === "archivado" ? "Archivado" : "Sin publicar"}</span> : null}
              </span>
            </span>
            {lineProblem ? null : <RowFigure amount={adminMoneyFromCents(Number(unitCents) * Number(line.quantity))} />}
          </button>
          {open ? <div className="px-3.5 pb-5 sm:px-4">
            <div className={lineGrid}>
              <div className="col-span-full sm:col-span-1">
                <ProductPicker id={`compra-producto-${index + 1}`} query={line.query} chosen={Boolean(line.productId)} products={products} usedAt={(id) => lineNumber(id, line.key)} inputRef={editQueryRef}
                  onType={(query) => { updateLine(line.key, { query, productId: "", cost: "" }); setMessage(null); }}
                  onPick={(picked) => pickForLine(line, picked)} onCreate={(name) => openCreate(line.key, name)} onChosenEnter={() => focusLater(editQtyRef, true)} />
              </div>
              <label className={fieldLabel}>Cantidad<input ref={editQtyRef} inputMode="numeric" autoComplete="off" value={line.quantity} onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => updateLine(line.key, { quantity: event.target.value })} onKeyDown={(event) => onEnter(event, () => focusLater(editCostRef, true))} className={adminUi.field + " tabular-nums"} /></label>
              <label className={fieldLabel}>Costo unitario<input ref={editCostRef} inputMode="decimal" autoComplete="off" placeholder="$" value={line.cost} onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => updateLine(line.key, { cost: event.target.value })} onKeyDown={(event) => onEnter(event, () => { closeRow(); })} className={adminUi.field + " tabular-nums"} /></label>
              <button type="button" onClick={closeRow} className={adminUi.secondary}>Listo</button>
            </div>
            {messageFor(line.key)}
            {creationFor(line.key)}
            {result ? <div className="mt-3 text-[.9375rem] tabular-nums"><Facts rows={[
              ["Código", product?.sku ?? "sin código"],
              ["Subtotal", adminMoneyFromCents(result.supplierLineTotalCents)],
              ["Envío que le toca", adminMoneyFromCents(result.allocatedShippingTotalCents)],
              ["Costo con envío, por unidad", adminMoneyFromCents(result.effectiveUnitCostCents)],
              ["Total con envío", adminMoneyFromCents(result.effectiveLineTotalCents)],
            ]} /></div> : null}
            <button type="button" onClick={() => removeLine(line.key)} className={adminUi.link + " mt-1 text-sf-danger"}>Quitar renglón</button>
          </div> : null}
        </li>;
      }) : <li className="px-5 py-8 text-center text-sf-muted"><b className="block text-sf-heading">Empezá por el primer renglón de la factura</b>Enter pasa de un casillero al siguiente y agrega el renglón.</li>}
    </ul>

    <div className="mt-6">
      <div ref={shippingFold}><More title="Envío" hint={shippingCents === null ? "importe no válido" : shippingCents === BigInt(0) ? "sin envío" : adminMoneyFromCents(Number(shippingCents))}>
        <label className={fieldLabel + " max-w-[340px]"}>Costo de envío<input ref={shippingRef} inputMode="decimal" autoComplete="off" placeholder="$" value={shipping}
          onChange={(event) => setShipping(event.target.value)} className={adminUi.field + " tabular-nums"} /></label>
        <p className={"mt-1.5 text-sm " + (shippingCents === null ? "font-semibold text-sf-danger" : "text-sf-muted")}>
          {shippingCents === null ? "Escribí un importe como 15000 o 15.000."
            : calculation && calculation.shippingCostCents > 0 ? `Productos ${adminMoneyFromCents(calculation.supplierSubtotalCents)}. El envío se reparte por unidad: ${wholePesos(calculation.shippingCostCents / calculation.totalUnits)} a cada una.`
            : "Se reparte por unidad entre los productos."}
        </p>
      </More></div>
      <div ref={dateFold}><More title="Fecha de compra" hint={draftDateHint(purchaseDate, today)}>
        <label className={fieldLabel + " max-w-[340px]"}>Fecha de compra<input ref={dateRef} type="date" value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)} className={adminUi.field} /></label>
      </More></div>
      <More title="Notas" hint={notes.trim() ? (notes.trim().length > 44 ? notes.trim().slice(0, 44) + "…" : notes.trim()) : "sin notas"}>
        <label className={fieldLabel}>Notas<textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} className={adminUi.field + " py-3"} /></label>
      </More>
    </div>

    <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-sf-border bg-sf-canvas px-4 pt-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] sm:-mx-8 sm:px-8">
      {state.status === "error" && !saving ? <p role="alert" className={dangerNote + " mb-3"}>{state.message}</p> : null}
      {saveProblem ? <p role="alert" className="mb-2 font-semibold text-sf-danger">{saveProblem}</p> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="min-w-0 flex-[1_1_9rem]">
          <p className="text-[1.3125rem] leading-tight font-bold tracking-[-.01em] tabular-nums">{!lines.length ? "Total $ 0" : calculation ? `Total ${adminMoneyFromCents(calculation.totalCostCents)}` : "Total sin calcular"}</p>
          {!lines.length ? <p className="text-sm text-sf-muted">Sin renglones</p>
            : problem || !calculation ? <p role="alert" className="text-sm font-semibold text-sf-danger">{problem}</p>
            : <p role="status" className="text-sm text-sf-muted tabular-nums">
              {plural(lines.length, "renglón", "renglones")} · {plural(calculation.totalUnits, "unidad", "unidades")}
              {calculation.shippingCostCents > 0 ? <span className="max-sm:hidden"> · productos {adminMoneyFromCents(calculation.supplierSubtotalCents)}</span> : null}
              {" · "}<button type="button" onClick={() => openFolded(shippingFold, shippingRef)} className="-my-3 min-h-11 font-semibold text-sf-olive underline decoration-sf-olive/30 underline-offset-4">{calculation.shippingCostCents > 0 ? `envío ${adminMoneyFromCents(calculation.shippingCostCents)}` : "Sumar envío"}</button>
            </p>}
        </div>
        <span className="order-3 basis-full text-[.8125rem] text-sf-muted sm:order-none sm:max-w-[215px] sm:basis-auto sm:text-right sm:text-sm">El stock y los costos cambian recién al confirmar la compra.</span>
        <button type="submit" disabled={saving} className={adminUi.primary}>{saving ? "Guardando borrador..." : "Guardar borrador"}</button>
      </div>
    </div>
  </form>;
}
