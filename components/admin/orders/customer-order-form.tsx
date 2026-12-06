"use client";

import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { useActionState, useMemo, useRef, useState } from "react";

import {
  saveCustomerOrderAction,
  type CustomerOrderActionState,
} from "@/app/admin/pedidos/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { moneyInputText, parseMoneyInputCents } from "@/lib/money-input";
import { getEffectiveCashPrice } from "@/lib/web-transfer-pricing";
import { matchesStoreSaleProduct } from "@/lib/store-sales";
import type {
  CustomerOrder,
  CustomerOrderProduct,
} from "@/services/customer-orders";

const initialState: CustomerOrderActionState = { status: "idle", message: "" };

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
}: {
  products: CustomerOrderProduct[];
  order?: CustomerOrder | null;
}) {
  const [state, action] = useActionState(saveCustomerOrderAction, initialState);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [lines, setLines] = useState<OrderLine[]>(() => initialLines(order, products));
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const quantityRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const completed = state.status === "success";

  const matches = useMemo(
    () => products.filter((product) => matchesStoreSaleProduct(product, query)).slice(0, 10),
    [products, query],
  );

  const total = lines.reduce(
    (sum, line) => sum + line.quantity * parseMoney(line.unitPrice),
    0,
  );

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
    <form action={action} className="mt-6 grid gap-6">
      {order ? <input type="hidden" name="orderId" value={order.id} /> : null}
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

      <section className="grid gap-4 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5 md:grid-cols-2">
        <label className="grid gap-2 text-sm font-semibold">
          Nombre del cliente
          <input name="customerName" required disabled={completed} defaultValue={order?.customer_name ?? ""} className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Teléfono / WhatsApp
          <input name="customerPhone" inputMode="tel" disabled={completed} defaultValue={order?.customer_phone ?? ""} className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Fecha estimada
          <input type="date" name="estimatedDate" disabled={completed} defaultValue={order?.estimated_date ?? ""} className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Notas
          <input name="notes" disabled={completed} defaultValue={order?.notes ?? ""} className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
        </label>
      </section>

      <section className="rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5">
        <h2 className="text-lg font-semibold">Productos y precio acordado</h2>
        <p className="mt-0.5 text-sm text-sf-muted">Puede incluir productos sin stock: no reserva ni descuenta inventario.</p>
        <div className="relative mt-4">
          <label className="grid gap-2 text-sm font-semibold">
            Buscar por nombre o SKU
            <input type="search" value={query} disabled={completed} onFocus={() => setSearchOpen(true)} onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }} className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
          </label>
          {searchOpen && query.trim() ? (
            <div className="absolute z-20 mt-2 grid max-h-72 w-full gap-1 overflow-y-auto rounded-xl border border-sf-border bg-sf-surface p-2 shadow-lg">
              {matches.length ? matches.map((product) => (
                <button key={product.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => selectProduct(product)} className="min-h-11 rounded-xl px-3 py-2 text-left hover:bg-sf-olive-soft/40 focus-visible:outline-2 focus-visible:outline-sf-olive">
                  <span className="block font-semibold">{product.name}</span>
                  <span className="text-xs text-sf-muted">Stock {product.stock} · Precio sugerido {adminMoney(defaultPrice(product))}</span>
                </button>
              )) : <p className="px-3 py-3 text-sm text-sf-muted">No se encontraron productos.</p>}
            </div>
          ) : null}
        </div>

        <div className="mt-4 grid gap-3">
          {lines.length === 0 ? <p className="rounded-xl border border-dashed border-sf-border p-5 text-center text-sm text-sf-muted">Agregá al menos un producto.</p> : lines.map((line) => (
            <article key={line.product.id} className="grid gap-3 rounded-xl border border-sf-border/80 bg-sf-canvas p-3 sm:p-4 md:grid-cols-[minmax(0,1.7fr)_7rem_9rem_9rem_auto] md:items-end">
              <div className="min-w-0">
                <input type="hidden" name="productId" value={line.product.id} />
                <p className="break-words font-semibold">{line.product.name}</p>
                <p className="mt-0.5 text-xs text-sf-muted">Stock actual: {line.product.stock}</p>
              </div>
              <label className="grid gap-2 text-sm font-semibold">Cantidad<input ref={(element) => { quantityRefs.current[line.product.id] = element; }} name="quantity" type="number" min="1" step="1" required value={line.quantity} disabled={completed} onChange={(event) => updateLine(line.product.id, { quantity: Math.max(1, Math.trunc(Number(event.target.value)) || 1) })} className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-surface px-3 font-normal" /></label>
              <label className="grid gap-2 text-sm font-semibold">Precio acordado<input name="unitPrice" inputMode="decimal" required value={line.unitPrice} disabled={completed} onChange={(event) => updateLine(line.product.id, { unitPrice: event.target.value })} className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-surface px-3 font-normal" /></label>
              <div className="text-sm"><span className="block text-xs text-sf-muted">Subtotal</span><strong>{adminMoney(line.quantity * parseMoney(line.unitPrice))}</strong></div>
              <button type="button" disabled={completed} onClick={() => setLines((current) => current.filter((item) => item.product.id !== line.product.id))} className="inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:cursor-not-allowed disabled:opacity-40">Quitar</button>
            </article>
          ))}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sf-border/80 bg-sf-olive-soft/30 p-4 sm:p-5">
        <div><span className="text-sm text-sf-muted">Total pedido</span><strong className="mt-0.5 block text-2xl tracking-tight">{adminMoney(total)}</strong></div>
        <p className="max-w-xl text-sm text-sf-muted">El stock sale al entregar.</p>
      </section>

      {state.status !== "idle" ? <div role={state.status === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm font-semibold ${state.status === "error" ? "bg-sf-danger-soft text-sf-danger" : "bg-sf-success-soft text-sf-success"}`}>{state.message}{state.orderId ? <Link href={`/admin/pedidos/${state.orderId}`} className="ml-2 underline">Ver pedido</Link> : null}</div> : null}

      <div className="flex flex-wrap justify-end gap-3">
        <Link href={order ? `/admin/pedidos/${order.id}` : "/admin/pedidos"} className="inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40">Cancelar</Link>
        <PendingSubmitButton pendingLabel="Guardando..." disabled={completed || lines.length === 0 || total <= 0} className="inline-flex h-11 items-center justify-center rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-50">{order ? "Guardar pedido" : "Crear pedido"}</PendingSubmitButton>
      </div>
    </form>
  );
}
