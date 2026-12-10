"use client";

import Link from "next/link";
import { useActionState, useId, useMemo, useState, type ReactNode } from "react";
import { quickEditProduct, type QuickEditActionState } from "@/app/admin/productos/actions";
import { LOW_STOCK_LIMIT } from "@/lib/admin/catalog-review";
import { parseAdminMoneyInput } from "@/lib/products/admin-price-calculation";
import { listPriceFromCash } from "@/lib/products/commercial-pricing";

export type QuickEditCardProduct = {
  id: string;
  name: string;
  subtitle: string;
  imageUrl: string | null;
  imageAlt: string;
  status: string;
  webVisible: boolean;
  featured: boolean;
  price: number;
  cash: number | null;
  cost: number | null;
  stock: number;
  updatedAt: string;
  family: boolean;
  usd: boolean;
};

type Draft = { cash?: string; cost?: string; stock?: number; status?: string; web?: boolean; featured?: boolean };

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const formatMoney = (value: number | null) => (value === null ? "$ —" : money.format(value));
const STATUS_OPTIONS = [["active", "Activo"], ["draft", "Borrador"], ["archived", "Archivado"]] as const;
const STATUS_STYLE: Record<string, string> = {
  active: "border-sf-olive/30 bg-sf-olive-soft text-sf-deep",
  draft: "border-sf-warning/30 bg-sf-warning-soft text-sf-warning",
  archived: "border-sf-border bg-sf-canvas text-sf-muted",
};
const IDLE: QuickEditActionState = { status: "idle", message: "" };

/** Whole pesos typed by the owner, or null while the text is not a valid amount. */
function pesos(text: string) {
  try {
    const cents = parseAdminMoneyInput(text);
    return cents > BigInt(0) ? Number(cents) / 100 : null;
  } catch {
    return null;
  }
}

function stockTag(stock: number) {
  if (stock <= 0) return { label: "Sin stock", className: "bg-sf-danger-soft text-sf-danger" };
  if (stock <= LOW_STOCK_LIMIT) return { label: "Stock bajo", className: "bg-sf-warning-soft text-sf-warning" };
  return { label: "En stock", className: "bg-sf-success-soft text-sf-success" };
}

function Box({ label, note, changed, children }: { label: string; note?: ReactNode; changed?: boolean; children: ReactNode }) {
  return (
    <div className={`grid min-w-0 content-start gap-1 rounded-xl border p-3 ${changed ? "border-sf-warning/50 bg-sf-warning-soft/40" : "border-transparent bg-sf-canvas"}`}>
      <span className="text-xs text-sf-muted">{label}</span>
      {children}
      {note ? <span className="text-xs text-sf-muted">{note}</span> : null}
    </div>
  );
}

const valueInput = "h-9 w-full min-w-0 rounded-xl border border-sf-border bg-sf-surface px-2 font-semibold outline-none transition focus:border-sf-olive disabled:border-transparent disabled:bg-transparent disabled:px-0";
const chip = "inline-flex h-9 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition disabled:cursor-not-allowed";

/**
 * One product of the list, edited in place (owner 10/12/2026): cash, cost, stock, status, web and featured in a
 * single save. The list price is derived from the cash price and never typed.
 */
export function QuickEditProductCard({ product, summary, editable, lockedNote, editHref }: {
  product: QuickEditCardProduct;
  summary?: ReactNode;
  editable: boolean;
  lockedNote?: ReactNode;
  editHref: string | null;
}) {
  const [draft, setDraft] = useState<Draft>({});
  const [reason, setReason] = useState("");
  const [submissionId, setSubmissionId] = useState(0);
  const reasonId = useId();
  const [state, formAction, pending] = useActionState(async (previous: QuickEditActionState, form: FormData) => {
    const result = await quickEditProduct(previous, form);
    if (result.status === "success") { setDraft({}); setReason(""); }
    return result;
  }, IDLE);

  const pricesLocked = !editable || product.usd;
  const cashText = draft.cash ?? (product.cash === null ? "" : String(product.cash));
  const costText = draft.cost ?? (product.cost === null ? "" : String(product.cost));
  const cash = draft.cash === undefined ? product.cash : pesos(draft.cash);
  const cost = draft.cost === undefined ? product.cost : pesos(draft.cost);
  const stock = draft.stock ?? product.stock;
  const status = draft.status ?? product.status;
  const web = draft.web ?? product.webVisible;
  const featured = draft.featured ?? product.featured;

  const changed = {
    cash: draft.cash !== undefined && cash !== product.cash,
    cost: draft.cost !== undefined && cost !== product.cost,
    stock: stock !== product.stock,
    status: status !== product.status,
    web: web !== product.webVisible,
    featured: featured !== product.featured,
  };
  const changes = Object.values(changed).filter(Boolean).length;
  const invalid = (draft.cash !== undefined && (cash === null || !Number.isInteger(cash))) || (draft.cost !== undefined && cost === null);

  // Derived, never stored: a simple product's list follows its cash price; family and USD lists stay as they are.
  const list = useMemo(() => {
    if (!changed.cash || product.family || cash === null || !Number.isInteger(cash)) return product.price;
    try { return listPriceFromCash(cash); } catch { return null; }
  }, [changed.cash, product.family, product.price, cash]);
  const margin = cash !== null && cost !== null ? cash - cost : null;
  const tag = stockTag(stock);
  const set = (next: Draft) => setDraft(current => ({ ...current, ...next }));
  const discard = () => { setDraft({}); setReason(""); };
  const blocked = pending || invalid || changes === 0 || (changed.stock && !reason.trim());

  return (
    <form
      action={formAction}
      onSubmit={() => setSubmissionId(id => id + 1)}
      onKeyDown={event => { if (event.key === "Escape" && changes > 0) discard(); }}
      className={`min-w-0 rounded-2xl border bg-sf-surface p-4 text-sm transition ${changes > 0 ? "border-sf-warning/60" : "border-sf-border/80"}`}
      id={`producto-${product.id}`}
    >
      <input type="hidden" name="productId" value={product.id} />
      <input type="hidden" name="expectedUpdatedAt" value={product.updatedAt} />
      <input type="hidden" name="submissionId" value={submissionId} />
      {changed.cash ? <input type="hidden" name="cash" value={cashText} /> : null}
      {changed.cost ? <input type="hidden" name="cost" value={costText} /> : null}
      {changed.stock ? <input type="hidden" name="newStock" value={stock} /> : null}
      {changed.status ? <input type="hidden" name="status" value={status} /> : null}
      {changed.web ? <input type="hidden" name="webVisible" value={String(web)} /> : null}
      {changed.featured ? <input type="hidden" name="featured" value={String(featured)} /> : null}

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="size-16 shrink-0 overflow-hidden rounded-xl border border-sf-border/80 bg-sf-canvas">
            {product.imageUrl ? <img src={product.imageUrl} alt={product.imageAlt} loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-xs text-sf-muted">Sin foto</span>}
          </div>
          <div className="min-w-0">
            <h2 className="break-words text-base font-semibold leading-snug">{product.name}</h2>
            <p className="break-words text-xs text-sf-muted">{product.subtitle}</p>
            {summary}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
          <label className="sr-only" htmlFor={`${reasonId}-status`}>Estado</label>
          <select
            id={`${reasonId}-status`}
            value={status}
            disabled={!editable}
            onChange={event => set({ status: event.target.value })}
            className={`${chip} appearance-none pr-3 ${STATUS_STYLE[status] ?? STATUS_STYLE.archived}`}
          >
            {STATUS_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button
            type="button"
            aria-pressed={web}
            disabled={!editable || product.family}
            title={product.family ? "La visibilidad se administra desde la familia" : undefined}
            onClick={() => set({ web: !web })}
            className={`${chip} ${web ? "border-sf-olive/30 bg-sf-olive-soft text-sf-deep" : "border-sf-border bg-sf-canvas text-sf-muted"}`}
          >
            {product.family ? "🔒 " : ""}{web ? "Visible en la web" : "Oculto en la web"}
          </button>
          <button
            type="button"
            aria-pressed={featured}
            disabled={!editable}
            onClick={() => set({ featured: !featured })}
            className={`${chip} ${featured ? "border-sf-olive bg-sf-olive text-sf-surface" : "border-sf-border bg-sf-surface text-sf-olive hover:border-sf-olive/40"}`}
          >
            {featured ? "★ Destacado" : "☆ Destacar"}
          </button>
        </div>
      </div>

      <div className="mt-4 grid min-w-0 grid-cols-2 gap-2 md:grid-cols-5">
        <Box label="Precio de lista" changed={list !== product.price} note={list !== product.price ? `antes ${formatMoney(product.price)}` : product.family ? "Lo fija la familia" : "Sale del contado"}>
          <span className="flex h-9 items-center font-semibold">🔒 {formatMoney(list)}</span>
        </Box>
        <Box label="Contado" changed={changed.cash} note={changed.cash ? `antes ${formatMoney(product.cash)}` : product.usd ? "Sale del dólar" : undefined}>
          <input aria-label="Precio de contado" inputMode="numeric" className={valueInput} value={cashText} disabled={pricesLocked}
            onChange={event => set({ cash: event.target.value })} aria-invalid={draft.cash !== undefined && cash === null} />
        </Box>
        <Box label="Costo" changed={changed.cost} note={changed.cost ? `antes ${formatMoney(product.cost)}` : product.usd ? "Sale del dólar" : undefined}>
          <input aria-label="Costo" inputMode="decimal" className={valueInput} value={costText} disabled={pricesLocked} placeholder="Sin cargar"
            onChange={event => set({ cost: event.target.value })} aria-invalid={draft.cost !== undefined && cost === null} />
        </Box>
        <Box label="Margen" note={margin === null ? "Falta contado o costo" : undefined}>
          <span className={`flex h-9 items-center font-semibold ${margin !== null && margin < 0 ? "text-sf-danger" : ""}`}>
            {margin === null || !cash ? "—" : `${formatMoney(margin)} · ${Math.round((margin / cash) * 100)}%`}
          </span>
        </Box>
        <Box label="Stock" changed={changed.stock} note={<span className={`inline-flex rounded-full px-2 py-0.5 font-semibold ${tag.className}`}>{tag.label}</span>}>
          <div className="flex h-9 items-center gap-1">
            <button type="button" aria-label="Restar uno" disabled={!editable || stock <= 0} onClick={() => set({ stock: stock - 1 })} className="size-9 shrink-0 rounded-xl border border-sf-border bg-sf-surface font-semibold text-sf-olive disabled:opacity-40">−</button>
            <input aria-label="Stock" inputMode="numeric" className={`${valueInput} text-center`} value={stock} disabled={!editable}
              onChange={event => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 0) set({ stock: value }); }} />
            <button type="button" aria-label="Sumar uno" disabled={!editable} onClick={() => set({ stock: stock + 1 })} className="size-9 shrink-0 rounded-xl border border-sf-border bg-sf-surface font-semibold text-sf-olive disabled:opacity-40">+</button>
          </div>
        </Box>
      </div>

      {lockedNote ? <div className="mt-3 text-xs text-sf-muted">{lockedNote}</div> : null}

      {changes > 0 ? (
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 border-t border-sf-border/70 pt-3">
          <span className="font-semibold text-sf-warning">{changes} cambio{changes === 1 ? "" : "s"}</span>
          {changed.stock ? <>
            <label className="sr-only" htmlFor={reasonId}>Motivo del cambio de stock</label>
            <input id={reasonId} name="reason" required value={reason} onChange={event => setReason(event.target.value)} placeholder="Motivo del cambio de stock"
              className="h-11 min-w-0 flex-1 rounded-xl border border-sf-border bg-sf-canvas px-3 outline-none focus:border-sf-olive" />
          </> : <span className="flex-1" />}
          <button type="button" onClick={discard} disabled={pending} className="h-11 rounded-xl border border-sf-border bg-sf-surface px-4 font-semibold text-sf-muted transition hover:border-sf-olive/40">Descartar</button>
          <button type="submit" disabled={blocked} className="h-11 rounded-xl bg-sf-olive px-5 font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-50">{pending ? "Guardando..." : "Guardar"}</button>
        </div>
      ) : null}

      <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs" aria-live="polite">
        <span className={state.status === "error" ? "font-semibold text-sf-danger" : "font-semibold text-sf-success"}>
          {state.status === "success" && changes === 0 ? "✓ Guardado" : state.status === "error" ? state.message : ""}
        </span>
        {editHref ? <Link href={editHref} className="font-semibold text-sf-olive hover:underline">Editar ficha completa →</Link> : null}
      </div>
    </form>
  );
}
