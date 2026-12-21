"use client";

import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";

import {
  saveCustomerOrderAction,
  type CustomerOrderActionState,
} from "@/app/admin/pedidos/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { AdminIcon } from "@/components/admin/admin-icons";
import { More } from "@/components/admin/consulta/reply-parts";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { moneyInputText, parseMoneyInputCents } from "@/lib/money-input";
import { getEffectiveCashPrice } from "@/lib/web-transfer-pricing";
import { matchesStoreSaleProduct } from "@/lib/store-sales";
import type {
  CustomerOrder,
  CustomerOrderProduct,
} from "@/services/customer-orders";

const initialState: CustomerOrderActionState = { status: "idle", message: "" };

const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";

type OrderLine = {
  product: CustomerOrderProduct;
  quantity: number;
  unitPrice: string;
};

function parseMoney(value: string) {
  return Number(parseMoneyInputCents(value) ?? BigInt(0)) / 100;
}

// Same cash price as the web, the local sale and the quick lookup (approved calculator price, else list × 0,75).
function defaultPrice(product: CustomerOrderProduct) {
  return getEffectiveCashPrice(product);
}

function initialLines(order: CustomerOrder | null, products: CustomerOrderProduct[]) {
  if (!order) return [];
  return order.order_items.map((item) => ({
    product: products.find((product) => product.id === item.product_id) ?? {
      id: item.product_id ?? item.id,
      name: item.product_name,
      slug: item.product_slug,
      sku: null,
      price: Number(item.unit_price),
      transfer_price: null,
      cash_price_approved_at: null,
      stock: 0,
      status: "active",
      categories: item.category_name ? { name: item.category_name } : null,
    },
    quantity: item.quantity,
    unitPrice: moneyInputText(Number(item.unit_price)),
  }));
}

export function CustomerOrderForm({
  products,
  order = null,
  totalPaid = 0,
}: {
  products: CustomerOrderProduct[];
  order?: CustomerOrder | null;
  totalPaid?: number;
}) {
  const [state, action] = useActionState(saveCustomerOrderAction, initialState);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [lines, setLines] = useState<OrderLine[]>(() => initialLines(order, products));
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [customer, setCustomer] = useState({ name: order?.customer_name ?? "", phone: order?.customer_phone ?? "", date: order?.estimated_date ?? "" });
  const [notes, setNotes] = useState(order?.notes ?? "");
  const quantityRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const completed = state.status === "success";
  const router = useRouter();
  const savedId = completed ? state.orderId : undefined;
  useEffect(() => { if (savedId) router.push(`/admin/pedidos/${savedId}`); }, [router, savedId]);

  const matches = useMemo(
    () => products.filter((product) => matchesStoreSaleProduct(product, query)).slice(0, 10),
    [products, query],
  );

  const total = lines.reduce(
    (sum, line) => sum + line.quantity * parseMoney(line.unitPrice),
    0,
  );

  const badPrice = lines.find((line) => parseMoney(line.unitPrice) <= 0);
  const belowPaid = total > 0 && total < totalPaid - 0.004;

  function selectProduct(product: CustomerOrderProduct) {
    setSearchOpen(false);
    setQuery("");
    setLines((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) => line.product.id === product.id
          ? { ...line, quantity: line.quantity + 1 }
          : line);
      }
      return [...current, { product, quantity: 1, unitPrice: moneyInputText(defaultPrice(product)) }];
    });
    requestAnimationFrame(() => quantityRefs.current[product.id]?.focus());
  }

  function updateLine(productId: string, patch: Partial<Pick<OrderLine, "quantity" | "unitPrice">>) {
    setLines((current) => current.map((line) => line.product.id === productId ? { ...line, ...patch } : line));
  }

  return (
    <form action={action} className="mt-6 grid gap-7">
      {order ? <input type="hidden" name="orderId" value={order.id} /> : null}
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

      <div className="grid items-end gap-4 md:grid-cols-3">
        <label className={label}>Cliente<input name="customerName" required disabled={completed} value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} className={adminUi.field} /></label>
        <label className={label}>Teléfono o WhatsApp<input name="customerPhone" inputMode="tel" disabled={completed} value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} className={adminUi.field} /></label>
        <label className={label}>Para cuándo<input type="date" name="estimatedDate" disabled={completed} value={customer.date} onChange={(event) => setCustomer({ ...customer, date: event.target.value })} className={adminUi.field} /></label>
      </div>

      <section>
        <div className="relative">
          <label className={label}>Qué te encargó
            <input type="search" value={query} disabled={completed} placeholder="Buscá por nombre o SKU" onFocus={() => setSearchOpen(true)} onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }}
              onKeyDown={(event) => { if (event.key !== "Enter") return; event.preventDefault(); if (matches[0]) selectProduct(matches[0]); }} className={adminUi.field} />
          </label>
          {searchOpen && query.trim() ? (
            <div className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-2xl border border-sf-border/80 bg-sf-surface p-1.5 shadow-lg">
              {matches.length ? matches.map((product) => (
                <button key={product.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => selectProduct(product)} className="flex min-h-12 w-full items-center justify-between gap-4 rounded-xl px-3 py-2 text-left hover:bg-sf-olive-soft/40 focus-visible:outline-2 focus-visible:outline-sf-olive">
                  <span className="min-w-0"><span className="block font-semibold wrap-anywhere">{product.name}</span><span className="text-sm text-sf-muted">{product.stock > 0 ? `Stock ${product.stock}` : "Sin stock"}</span></span>
                  <span className="shrink-0 tabular-nums">{adminMoney(defaultPrice(product))}</span>
                </button>
              )) : <p className="px-3 py-3 text-sf-muted">No se encontraron productos.</p>}
            </div>
          ) : null}
        </div>
        <p className="mt-2 text-[.9375rem] text-sf-muted">Puede incluir productos sin stock: no reserva ni descuenta inventario hasta entregar.</p>

        {lines.length === 0 ? <p className={adminUi.empty + " mt-4"}>Agregá al menos un producto.</p> : <ul className={adminUi.list + " mt-4"}>{lines.map((line) => (
          <li key={line.product.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-end gap-3 border-b border-sf-border p-4 last:border-b-0 md:grid-cols-[minmax(0,1fr)_5.5rem_9rem_8rem_auto]">
            <div className="col-span-3 min-w-0 md:col-span-1 md:self-center">
              <input type="hidden" name="productId" value={line.product.id} />
              <p className="font-semibold wrap-anywhere">{line.product.name}</p>
              <p className="text-sm text-sf-muted">Stock {line.product.stock}</p>
            </div>
            <label className={label}>Cantidad<input ref={(element) => { quantityRefs.current[line.product.id] = element; }} name="quantity" type="number" min="1" step="1" required value={line.quantity} disabled={completed} onChange={(event) => updateLine(line.product.id, { quantity: Math.max(1, Math.trunc(Number(event.target.value)) || 1) })} className={adminUi.field} /></label>
            <label className={label}>Precio acordado<input name="unitPrice" inputMode="decimal" required value={line.unitPrice} disabled={completed} aria-invalid={parseMoney(line.unitPrice) <= 0} onChange={(event) => updateLine(line.product.id, { unitPrice: event.target.value })} className={adminUi.field} /></label>
            <p className="order-last col-span-3 text-right font-semibold tabular-nums md:order-none md:col-span-1 md:flex md:min-h-12 md:items-center md:justify-end"><span className="sr-only">Subtotal </span>{adminMoney(line.quantity * parseMoney(line.unitPrice))}</p>
            <button type="button" disabled={completed} aria-label={`Quitar ${line.product.name}`} onClick={() => setLines((current) => current.filter((item) => item.product.id !== line.product.id))} className="grid size-11 place-items-center rounded-xl text-sf-muted hover:bg-sf-olive-soft/60 focus-visible:outline-2 focus-visible:outline-sf-olive disabled:opacity-40"><AdminIcon name="close" /></button>
          </li>
        ))}</ul>}
      </section>

      <More title="Notas" hint={notes}><input name="notes" aria-label="Notas" disabled={completed} value={notes} onChange={(event) => setNotes(event.target.value)} className={adminUi.field} /></More>

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-sf-border bg-sf-canvas px-4 py-4 sm:mx-0 sm:px-0">
        {belowPaid ? <p role="alert" className="mb-3 font-semibold text-sf-danger">El total no puede quedar debajo de los {adminMoney(totalPaid)} ya pagados.</p>
          : badPrice ? <p role="alert" className="mb-3 font-semibold text-sf-danger">Revisá el precio de {badPrice.product.name}.</p> : null}
        {state.status !== "idle" ? <p role={state.status === "error" ? "alert" : "status"} className={"mb-3 font-semibold " + (state.status === "error" ? "text-sf-danger" : "text-sf-success")}>{state.message}{savedId ? <Link href={`/admin/pedidos/${savedId}`} className="ml-2 underline">Ver encargo</Link> : null}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>Total <strong className="ml-1 text-xl tabular-nums">{adminMoney(total)}</strong>{totalPaid > 0 ? <span className="block text-sm text-sf-muted">con {adminMoney(totalPaid)} ya pagados</span> : null}</p>
          <div className="flex gap-2.5">
            <Link href={order ? `/admin/pedidos/${order.id}` : "/admin/pedidos"} className={adminUi.secondary}>Cancelar</Link>
            <PendingSubmitButton pendingLabel="Guardando..." disabled={completed || lines.length === 0 || total <= 0 || belowPaid || Boolean(badPrice)} className={adminUi.primary}>{order ? "Guardar encargo" : "Crear encargo"}</PendingSubmitButton>
          </div>
        </div>
      </div>
    </form>
  );
}
