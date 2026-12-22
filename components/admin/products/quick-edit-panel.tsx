"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, type ReactNode } from "react";
import { quickEditProduct, type QuickEditActionState } from "@/app/admin/productos/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { Facts } from "@/components/admin/orders/list-parts";
import type { ProductRow } from "@/lib/admin/product-list";
import { STOCK_REASON_SUGGESTIONS } from "@/lib/admin/stock-reasons";
import { parseAdminMoneyInput } from "@/lib/products/admin-price-calculation";
import { cashPriceFromCost, listPriceFromCash } from "@/lib/products/commercial-pricing";
import { parseUsdDecimal } from "@/lib/usd-pricing";

type Draft = { cash?: string; cost?: string; markup?: string; stock?: number; status?: string; web?: boolean; featured?: boolean };

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const plain = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const formatMoney = (value: number | null) => (value === null ? "Sin cargar" : money.format(value));
const STATUS_OPTIONS = [["active", "Activo"], ["draft", "Borrador"], ["archived", "Archivado"]] as const;
const IDLE: QuickEditActionState = { status: "idle", message: "" };
const FORM_ID = "producto-rapido";
const label = "flex min-h-6 items-baseline justify-between gap-2 text-[.9375rem] font-semibold";
const line = "flex min-h-14 items-center justify-between gap-3 border-b border-sf-border/70 py-2";
const check = "size-6 shrink-0 accent-sf-olive";
const step = "grid size-11 shrink-0 place-items-center rounded-xl border border-sf-border bg-sf-surface text-lg font-semibold text-sf-heading hover:border-sf-olive/50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-sf-olive";

/** Whole pesos typed by the owner, or null while the text is not a valid amount. */
function pesos(text: string) {
  try {
    const cents = parseAdminMoneyInput(text);
    return cents > BigInt(0) ? Number(cents) / 100 : null;
  } catch {
    return null;
  }
}

const Before = ({ value }: { value: ReactNode }) => <span className="text-sm font-normal text-sf-muted">antes {value}</span>;

/** What the panel must say only when it is out of the ordinary: why it cannot be sold, hidden, incomplete or locked. */
function Notes({ row }: { row: ProductRow }) {
  const notes: ReactNode[] = [];
  if (row.readOnly) notes.push("Registro viejo: sólo consulta, sin edición, ajustes ni ventas nuevas.");
  if (row.combo) notes.push(<>Combo: sus precios y disponibilidad salen de sus piezas. <Link href="/admin/productos/componentes" className="underline underline-offset-4">Ver Cargadores</Link></>);
  if (row.usd) notes.push(<>Contado y costo salen del dólar MEP. <Link href="/admin/productos/dolar" className="underline underline-offset-4">Precios en dólares</Link></>);
  if (!row.readOnly && row.notSold) notes.push(`No se puede vender: ${row.notSold.join(", ").toLowerCase()}.`);
  if (!row.readOnly && row.notOnWeb) notes.push(`No se ve en la web: ${row.notOnWeb.join(", ").toLowerCase()}.`);
  if (row.issues.length) notes.push(`Falta: ${row.issues.map(issue => issue.replace(" válido", "").replace("Sin ", "").toLowerCase()).join(", ")}.`);
  if (row.quality && row.quality.score < 100) notes.push(`Ficha ${row.quality.score} %: falta ${row.quality.missing.join(", ").toLowerCase()}.`);
  if (!notes.length) return null;
  return <div className={adminUi.note + " mb-5 grid gap-1.5"}>{notes.map((note, index) => <p key={index}>{note}</p>)}</div>;
}

function Links({ row }: { row: ProductRow }) {
  return <div className="mt-4 flex flex-wrap gap-x-5">
    {row.readOnly ? null : <Link href={`/admin/productos/${row.id}/editar`} className={adminUi.link}>Abrir ficha completa</Link>}
    {row.combo || row.readOnly ? null : <Link href={`/admin/inventario?view=movements&product=${encodeURIComponent(row.id)}`} className={adminUi.link}>Ver movimientos</Link>}
    {row.familyId ? <Link href={`/admin/productos/familias/${row.familyId}`} className={adminUi.link}>Ver la familia</Link> : null}
  </div>;
}

/** Read-only rows (combos and old records): the same figures, nothing to type. */
function ReadOnly({ row }: { row: ProductRow }) {
  return <>
    <Facts rows={[
      ["Contado", formatMoney(row.cash)],
      ["Lista", formatMoney(row.price)],
      !row.combo && ["Costo", formatMoney(row.cost)],
      [row.combo ? "Disponibles" : "Stock", plain.format(row.stock)],
      ["Estado", STATUS_OPTIONS.find(([value]) => value === row.status)?.[1] ?? row.status],
    ]} />
    <Links row={row} />
  </>;
}

/**
 * Quick edit of one product (owner 10/12/2026, panel 19/12/2026): cost, %, cash, stock, status, web and featured in a
 * single save. With a cost and a % both prices come from them (owner 21/12/2026); otherwise the list price follows the
 * cash price and is never typed. Closing the panel discards the draft.
 */
export function QuickEditPanel({ row, onClose }: { row: ProductRow; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>({});
  const [reason, setReason] = useState("");
  const [submissionId, setSubmissionId] = useState(0);
  const [state, formAction, pending] = useActionState(async (previous: QuickEditActionState, form: FormData) => {
    const result = await quickEditProduct(previous, form);
    if (result.status === "success") { setDraft({}); setReason(""); }
    return result;
  }, IDLE);

  const pricesLocked = !row.editable || row.usd;
  const cashText = draft.cash ?? (row.cash === null ? "" : String(row.cash));
  const costText = draft.cost ?? (row.cost === null ? "" : String(row.cost));
  const markupText = draft.markup ?? (row.markup === null ? "" : String(row.markup));
  const cost = draft.cost === undefined ? row.cost : pesos(draft.cost);
  const markup = draft.markup === undefined ? row.markup : markupText.trim() ? parseUsdDecimal(markupText, 0, 10000) : null;
  const markupInvalid = draft.markup !== undefined && markupText.trim() !== "" && markup === null;
  // Derived, never stored: with a cost and a %, the contado the database will set.
  const fromCost = useMemo(() => {
    if (markup === null || cost === null || cost <= 0) return null;
    try { return cashPriceFromCost(cost, markup); } catch { return null; }
  }, [markup, cost]);
  const cash = fromCost ?? (draft.cash === undefined ? row.cash : pesos(draft.cash));
  const stock = draft.stock ?? row.stock;
  const status = draft.status ?? row.status;
  const web = draft.web ?? row.webVisible;
  const featured = draft.featured ?? row.featured;

  const changed = {
    cash: fromCost === null && draft.cash !== undefined && cash !== row.cash,
    cost: draft.cost !== undefined && cost !== row.cost,
    markup: draft.markup !== undefined && !markupInvalid && markup !== row.markup,
    stock: stock !== row.stock,
    status: status !== row.status,
    web: web !== row.webVisible,
    featured: featured !== row.featured,
  };
  const changes = Object.values(changed).filter(Boolean).length;
  const invalid = (changed.cash && (cash === null || !Number.isInteger(cash))) || (draft.cost !== undefined && cost === null) || markupInvalid;

  // Derived, never stored: the list follows the cash price; without a %, family and USD lists stay as they are.
  const list = useMemo(() => {
    if (fromCost === null && (!changed.cash || row.familyId)) return row.price;
    if (cash === null || !Number.isInteger(cash)) return row.price;
    try { return listPriceFromCash(cash); } catch { return null; }
  }, [fromCost, changed.cash, row.familyId, row.price, cash]);
  const margin = cash !== null && cost !== null ? cash - cost : null;
  const set = (next: Draft) => setDraft(current => ({ ...current, ...next }));
  const discard = () => { setDraft({}); setReason(""); };
  const blocked = pending || invalid || changes === 0 || (changed.stock && !reason.trim());
  const subtitle = [row.category ?? "Sin categoría", row.code ? `código ${row.code}` : "sin código", row.combo ? "combo" : ""].filter(Boolean).join(", ");

  const footer = row.editable && (changes > 0 || state.status === "error") ? <>
    {state.status === "error" ? <p role="alert" className="basis-full font-semibold text-sf-danger">{state.message}</p> : null}
    <span className="mr-auto font-semibold text-sf-warning">{changes ? `${changes} ${changes === 1 ? "cambio" : "cambios"}` : ""}</span>
    <button type="button" onClick={discard} disabled={pending || !changes} className={adminUi.secondary}>Descartar</button>
    <button type="submit" form={FORM_ID} disabled={blocked} className={adminUi.primary}>{pending ? "Guardando…" : "Guardar"}</button>
  </> : null;

  return <SidePanel id="producto-panel" open onClose={onClose} title={row.name} subtitle={subtitle} footer={footer}>
    <Notes row={row} />
    {!row.editable ? <ReadOnly row={row} /> : <form id={FORM_ID} action={formAction} onSubmit={() => setSubmissionId(id => id + 1)}>
      <input type="hidden" name="productId" value={row.id} />
      <input type="hidden" name="expectedUpdatedAt" value={row.updatedAt} />
      <input type="hidden" name="submissionId" value={submissionId} />
      {changed.cash ? <input type="hidden" name="cash" value={cashText} /> : null}
      {changed.cost ? <input type="hidden" name="cost" value={costText} /> : null}
      {changed.markup ? <input type="hidden" name="markup" value={markupText} /> : null}
      {changed.stock ? <input type="hidden" name="newStock" value={stock} /> : null}
      {changed.status ? <input type="hidden" name="status" value={status} /> : null}
      {changed.web ? <input type="hidden" name="webVisible" value={String(web)} /> : null}
      {changed.featured ? <input type="hidden" name="featured" value={String(featured)} /> : null}

      <div className="grid grid-cols-2 items-end gap-3">
        <label className="grid min-w-0 gap-1.5">
          <span className={label}>Costo {changed.cost ? <Before value={row.cost === null ? "sin cargar" : plain.format(row.cost)} /> : null}</span>
          <input inputMode="decimal" className={adminUi.field} value={costText} disabled={pricesLocked} placeholder="Sin cargar"
            onChange={event => set({ cost: event.target.value })} aria-invalid={draft.cost !== undefined && cost === null} />
        </label>
        <label className="grid min-w-0 gap-1.5">
          <span className={label}>% de ganancia {changed.markup ? <Before value={row.markup === null ? "sin %" : `${percent.format(row.markup)} %`} /> : null}</span>
          <input inputMode="decimal" className={adminUi.field} value={markupText} disabled={pricesLocked} placeholder="Sin %"
            onChange={event => set({ markup: event.target.value })} aria-invalid={markupInvalid} />
        </label>
        <label className="grid min-w-0 gap-1.5">
          <span className={label}>Contado {cash !== row.cash ? <Before value={plain.format(row.cash ?? 0)} /> : null}</span>
          <input inputMode="numeric" className={adminUi.field} value={fromCost === null ? cashText : String(fromCost)} disabled={pricesLocked || fromCost !== null}
            onChange={event => set({ cash: event.target.value })} aria-invalid={changed.cash && cash === null} />
        </label>
      </div>

      <div className="mt-3">
        <div className={line}>
          <span className="text-sf-muted">{row.familyId && fromCost === null ? "Lista, la fija la familia" : "Lista"}</span>
          <span className="text-right font-semibold tabular-nums">{formatMoney(list)} {list !== row.price ? <Before value={plain.format(row.price)} /> : null}</span>
        </div>
        <div className={line}>
          <span className="text-sf-muted">Ganancia</span>
          {margin === null || !cash ? <span className="text-sf-muted">Falta contado o costo</span>
            : margin < 0 ? <span className="font-semibold text-sf-danger tabular-nums">Perdés {money.format(-margin)}</span>
            : <span className="font-semibold tabular-nums">{money.format(margin)} <span className="font-normal text-sf-muted">{Math.round((margin / cash) * 100)} %</span></span>}
        </div>
        <div className={line}>
          <span className="font-semibold">Stock {changed.stock ? <Before value={row.stock} /> : null}</span>
          <span className="flex items-center gap-2">
            <button type="button" aria-label="Restar uno" disabled={stock <= 0} onClick={() => set({ stock: stock - 1 })} className={step}>−</button>
            <input aria-label="Stock" inputMode="numeric" className={adminUi.field + " w-[72px] text-center tabular-nums"} value={stock}
              onChange={event => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 0) set({ stock: value }); }} />
            <button type="button" aria-label="Sumar uno" onClick={() => set({ stock: stock + 1 })} className={step}>+</button>
          </span>
        </div>
        {changed.stock ? <div className="grid gap-2.5 border-b border-sf-border/70 py-3">
          <label className="grid gap-1.5"><span className={label}>Motivo del cambio de stock</span>
            <input name="reason" required value={reason} maxLength={200} onChange={event => setReason(event.target.value)} className={adminUi.field} /></label>
          <div className="flex flex-wrap gap-2">{STOCK_REASON_SUGGESTIONS.map(text => <button key={text} type="button" aria-pressed={reason === text} onClick={() => setReason(text)} className={adminUi.chip}>{text}</button>)}</div>
        </div> : null}
        <div className={line}>
          <span className="font-semibold">Estado</span>
          <span className="flex flex-wrap justify-end gap-1.5">{STATUS_OPTIONS.map(([value, text]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => set({ status: value })} className={adminUi.chip + " px-3.5"}>{text}</button>)}</span>
        </div>
        <label className={line}>
          <span className="font-semibold">Mostrar en la web {row.familyId ? <span className="block text-sm font-normal text-sf-muted">Lo cambia la familia</span> : null}</span>
          <input type="checkbox" checked={web} disabled={Boolean(row.familyId)} onChange={event => set({ web: event.target.checked })} className={check} />
        </label>
        <label className={line}>
          <span className="font-semibold">Destacado</span>
          <input type="checkbox" checked={featured} onChange={event => set({ featured: event.target.checked })} className={check} />
        </label>
      </div>
      <p aria-live="polite" className="mt-3 min-h-6 font-semibold text-sf-success">{state.status === "success" && changes === 0 ? "Guardado" : ""}</p>
      <Links row={row} />
    </form>}
  </SidePanel>;
}
