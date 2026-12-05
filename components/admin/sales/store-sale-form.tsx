"use client";
import { UnsavedChangesGuard } from "@/components/admin/unsaved-changes-guard";
import { adminMoney } from "@/lib/admin/money";
import { commercialDate } from "@/lib/commercial-reporting/periods";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useRef, useState } from "react";

import {
  createStoreSaleAction,
  type StoreSaleActionState,
} from "@/app/admin/ventas/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { parseMoneyInputCents } from "@/lib/money-input";
import {
  calculateEnteredPayments,
  calculateStoreSalePricing,
  parseStoreSaleUnitPrice,
  type StoreSalePaymentMethod,
  matchesStoreSaleProduct,
} from "@/lib/store-sales";
import type { StoreSaleProduct } from "@/services/store-sales";
import { commercialLineKey, fitsComponentInventory, componentIds, componentPublicationName, type ComponentRecipe, type CableConnector } from "@/lib/products/component-combos";


const initialState: StoreSaleActionState = { status: "idle", message: "" };

type SaleLine = {
  comboConnector?: CableConnector;
  components?: { productId: string; stock: number }[];
  product: StoreSaleProduct;
  quantity: number;
  saleUnitPrice?: string;
};

const saleLineKey = (line: SaleLine) => commercialLineKey(line.product.id, line.comboConnector);

type PaymentLine = {
  key: string;
  method: StoreSalePaymentMethod;
  amount: string;
};

function parseAmount(value: string) {
  return Number(parseMoneyInputCents(value) ?? BigInt(0)) / 100;
}

function moneyInputText(value: number) {
  return value.toFixed(2).replace(".", ",");
}

function newPayment(): PaymentLine {
  return { key: crypto.randomUUID(), method: "cash", amount: "" };
}

export function StoreSaleForm({ products, recipes = [], initialProductId, initialSaleDate }: { products: StoreSaleProduct[]; recipes?: ComponentRecipe[]; initialProductId?:string; initialSaleDate?:string }) {
  const [version, setVersion] = useState(0);
  const router = useRouter();
  return <StoreSaleEntryForm key={version} products={products} recipes={recipes} initialSaleDate={initialSaleDate} initialProductId={version===0?initialProductId:undefined} onNextSale={() => {
    router.refresh();
    setVersion(current => current + 1);
  }} />;
}

// Search-result preview: the product's cash price with cash/transfer, its list price otherwise.
function suggestedUnitPrice(product: { price: number | string; cash_price?: number }, methods: string[]) {
  return calculateStoreSalePricing([{ price: Number(product.price), cashPrice: product.cash_price, quantity: 1 }], methods).items[0].unitPrice;
}

function StoreSaleEntryForm({ products, recipes, onNextSale, initialProductId, initialSaleDate }: { products: StoreSaleProduct[]; recipes: ComponentRecipe[]; onNextSale: () => void; initialProductId?:string; initialSaleDate?:string }) {
  const [state, action] = useActionState(createStoreSaleAction, initialState);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [lines, setLines] = useState<SaleLine[]>(()=>{
    const product=products.find(product=>product.id===initialProductId&&product.unavailableReason===null);
    return product?[{product,quantity:1}]:[];
  });
  const [componentError, setComponentError] = useState("");
  const [{ rows: paymentRows, manual: manualPayments }, setPaymentState] = useState(() => ({
    rows: [newPayment()],
    manual: false,
  }));
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const quantityRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const today = initialSaleDate ?? commercialDate(new Date().toISOString());
  const [saleDate, setSaleDate] = useState(today);

  const choices = useMemo(() => [...products, ...recipes.flatMap(recipe => (["cc", "lightning"] as const).map(connector => {
    const parts = componentIds(recipe, connector).map(id => products.find(p => p.id === id));
    if (parts.some(p => !p) || !recipe.prices_approved || !recipe.combo_price_version || !recipe.combo_list_price) return null;
    return { ...parts[0]!, id: `${recipe.presentation_product}:${connector}`, name: componentPublicationName(connector),
      sku: null, price: recipe.combo_list_price, cash_price: undefined, stock: Math.min(...parts.map(p => p!.stock)),
      unavailableReason: parts.find(p => p!.unavailableReason !== null)?.unavailableReason ?? null, comboRecipe: recipe, comboConnector: connector };
  }).filter((p): p is NonNullable<typeof p> => p !== null))], [products, recipes]);
  const matches = useMemo(() => {
    return choices
      .filter((product) => matchesStoreSaleProduct(product, query))
      .sort((a, b) => Number(a.unavailableReason !== null) - Number(b.unavailableReason !== null))
      .slice(0, 10);
  }, [choices, query]);

  const previewMethods = paymentRows.map((payment) => payment.method);
  const previewPrices = new Map(matches.map((product) => [product.id, suggestedUnitPrice(product, previewMethods)]));
  const pricingLines = lines.map((line) => ({
    price: Number(line.product.price), cashPrice: line.product.cash_price,
    quantity: line.quantity, isCombo: Boolean(line.comboConnector),
  }));
  const suggestedPricing = calculateStoreSalePricing(pricingLines, previewMethods);
  let pricing: typeof suggestedPricing | null = suggestedPricing;
  let priceError = "";
  try {
    if (lines.some(line => line.saleUnitPrice !== undefined)) pricing = calculateStoreSalePricing(
      lines.map((line, index) => ({ ...pricingLines[index],
        ...(line.saleUnitPrice !== undefined ? { saleUnitPrice: parseStoreSaleUnitPrice(line.saleUnitPrice) } : {}) })),
      previewMethods,
    );
  } catch (error) {
    pricing = null;
    priceError = error instanceof Error ? error.message : "Revisá el precio de venta.";
  }
  const total = pricing?.total ?? 0;
  const automaticAmount = total > 0 ? moneyInputText(total) : "";
  const payments = manualPayments ? paymentRows : [{ ...paymentRows[0], amount: automaticAmount }];
  const paid = calculateEnteredPayments(
    payments.map((payment) => ({
      method: payment.method,
      amount: parseAmount(payment.amount),
    })),
  );
  const remaining = manualPayments && pricing ? Math.max(Math.round((total - paid) * 100) / 100, 0) : 0;
  const overpayment = manualPayments && paid > total && total > 0;
  const invalidPayment = payments.some((payment) => payment.amount.trim() !== "" && parseMoneyInputCents(payment.amount) === null);
  const completed = state.status === "success";

  function fillRemaining(key: string) {
    const payment = payments.find((item) => item.key === key);
    if (!payment || remaining <= 0) return;
    updatePayment(key, { amount: moneyInputText(parseAmount(payment.amount) + remaining) });
  }

  function applyLines(next: SaleLine[]) {
    if (!fitsComponentInventory(next.map(line => ({ productId: line.product.id, stock: line.product.stock, quantity: line.quantity, components: line.components })))) {
      setComponentError("No hay stock compartido suficiente para esa selección. Revisá las cantidades."); return;
    }
    setLines(next); setComponentError("");
  }
  function selectProduct(product: StoreSaleProduct & { comboRecipe?: ComponentRecipe; comboConnector?: CableConnector }) {
    if (product.unavailableReason !== null) return;
    if (product.comboRecipe && product.comboConnector) {
      selectCombo(product.comboRecipe, product.comboConnector); setSearchOpen(false); setQuery(""); return;
    }
    setSearchOpen(false); setQuery("");
    const existing = lines.find(line => !line.comboConnector && line.product.id === product.id);
    applyLines(existing ? lines.map(line => !line.comboConnector && line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line) : [...lines, { product, quantity: 1 }]);
    requestAnimationFrame(() => quantityRefs.current[product.id]?.focus());
  }
  function updateQuantity(key: string, quantity: number) {
    applyLines(lines.map(line => saleLineKey(line) === key ? { ...line, quantity: Math.max(1, Math.trunc(quantity) || 1) } : line));
  }

  function selectCombo(recipe: ComponentRecipe, connector: CableConnector) {
    try {
      const selection = componentIds(recipe, connector).map(id => products.find(p => p.id === id));
      if (selection.some(p => !p || p.unavailableReason !== null)) throw new Error("Falta aprobar un precio o habilitar un componente. No se agregó el conjunto.");
      if (!recipe.prices_approved || !recipe.combo_list_price || !recipe.combo_price_version) throw new Error("El conjunto no tiene precio aprobado.");
      const components = (selection as StoreSaleProduct[]).map(p => ({ productId: p.id, stock: p.stock }));
      const key = commercialLineKey(recipe.presentation_product, connector);
      const existing = lines.find(l => saleLineKey(l) === key);
      const line: SaleLine = { ...existing, product: { ...selection[0]!, id: recipe.presentation_product, name: componentPublicationName(connector), price: recipe.combo_list_price, stock: Math.min(...components.map(p => p.stock)), sku: null }, quantity: (existing?.quantity ?? 0) + 1, comboConnector: connector, components };
      applyLines(existing ? lines.map(l => saleLineKey(l) === key ? line : l) : [...lines, line]);
    } catch (error) { setComponentError(error instanceof Error ? error.message : "No se pudo agregar el conjunto."); }
  }

  function updatePayment(key: string, patch: Partial<Pick<PaymentLine, "method" | "amount">>) {
    setPaymentState(current => ({
      manual: current.manual || patch.amount !== undefined,
      rows: current.rows.map((payment) =>
        payment.key === key ? { ...payment, ...patch } : payment,
      ),
    }));
  }

  function addPayment() {
    const added = newPayment();
    setPaymentState(current => ({
      manual: true,
      rows: [...(current.manual ? current.rows : [{ ...current.rows[0], amount: automaticAmount }]), added],
    }));
  }

  function removePayment(key: string) {
    setPaymentState(current => ({ ...current, rows: current.rows.filter(payment => payment.key !== key) }));
  }

  return (
    <form action={action} className="mt-8 grid gap-6">
      <UnsavedChangesGuard enabled={!completed} dirty={lines.length>0 || payments.some(payment=>Boolean(payment.amount))}/>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

      <section className="rounded-[2rem] border border-[#8B5E3C]/15 bg-white/70 p-5 shadow-sm">
        <label className="grid max-w-xs gap-2 text-sm font-semibold">Fecha de venta<input type="date" name="saleDate" value={saleDate} onChange={event=>setSaleDate(event.target.value)} min="1900-01-01" max={today} required disabled={completed} className="h-12 min-w-0 rounded-2xl border border-[#8B5E3C]/20 bg-white px-4"/></label>
        {saleDate<today?<p role="note" className="mt-3 text-sm font-semibold text-[#8B5E3C]">Venta anterior. Confirmá que no esté registrada: se descontará del stock actual.</p>:null}
      </section>

      <section className="rounded-[2rem] border border-[#8B5E3C]/15 bg-white/70 p-5 shadow-sm">
        <h2 className="text-xl font-semibold">Productos</h2>
        {componentError ? <p role="alert" className="mt-3 text-sm">{componentError}</p> : null}
        <div className="relative mt-5">
          <label className="grid gap-2 text-sm font-semibold">
            Buscar por nombre o SKU
            <input
              type="search"
              value={query}
              disabled={completed}
              onFocus={() => setSearchOpen(true)}
              onChange={(event) => {
                setQuery(event.target.value);
                setSearchOpen(true);
              }}
              placeholder="Escribí para buscar"
              className="h-12 min-w-0 rounded-2xl border border-[#8B5E3C]/20 bg-[#F7F4ED] px-4 outline-none focus:border-[#556B2F] disabled:opacity-60"
            />
          </label>
          {searchOpen && query.trim() ? (
            <div className="absolute z-20 mt-2 grid max-h-72 w-full gap-1 overflow-y-auto rounded-2xl border border-[#8B5E3C]/20 bg-white p-2 shadow-lg">
              {matches.length ? (
                matches.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    disabled={product.unavailableReason !== null}
                    onClick={() => selectProduct(product)}
                    className="min-h-12 rounded-xl px-3 py-2 text-left transition hover:bg-[#556B2F]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#556B2F] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span className="block font-semibold">{product.name}</span>
                    <span className="text-xs text-[#1F1F1F]/55">
                      {product.sku ? `SKU ${product.sku} · ` : ""}
                      Stock {product.stock} · {product.unavailableReason ?? adminMoney(previewPrices.get(product.id)!)}
                    </span>
                  </button>
                ))
              ) : (
                <p className="px-3 py-3 text-sm text-[#1F1F1F]/60">
                  No se encontraron productos. En esta pantalla no se crean productos nuevos.
                </p>
              )}
            </div>
          ) : null}
        </div>

        <div className="mt-5 grid gap-3">
          {lines.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#8B5E3C]/25 p-5 text-center text-sm text-[#1F1F1F]/55">
              Agregá al menos un producto para registrar la venta.
            </p>
          ) : (
            lines.map((line, index) => {
              const suggested = suggestedPricing.items[index].unitPrice;
              const priced = pricing?.items[index];
              return (
                <article
                  key={saleLineKey(line)}
                  className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-end gap-3 rounded-2xl border border-[#8B5E3C]/15 bg-[#F7F4ED] p-4 md:grid-cols-[minmax(0,1.7fr)_minmax(4.5rem,8rem)_minmax(7.5rem,11rem)_minmax(6rem,9rem)_auto]"
                >
                  <div className="col-span-2 min-w-0 md:col-span-1">
                    <input type="hidden" name="productId" value={line.product.id} /><input type="hidden" name="comboConnector" value={line.comboConnector ?? ""}/>
                    <p className="break-words font-semibold">{line.product.name}</p>
                    <p className="mt-1 text-xs text-[#1F1F1F]/55">
                      Stock disponible: {line.product.stock}
                      {line.product.sku ? ` · SKU ${line.product.sku}` : ""}
                    </p>
                  </div>
                  <label className="grid gap-2 text-sm font-semibold">
                    Cantidad
                    <input
                      ref={(element) => {
                        quantityRefs.current[saleLineKey(line)] = element;
                      }}
                      name="quantity"
                      type="number"
                      min="1"
                      max={line.product.stock}
                      step="1"
                      required
                      disabled={completed}
                      value={line.quantity}
                      onChange={(event) => updateQuantity(saleLineKey(line), Number(event.target.value))}
                      className="h-12 min-w-0 w-full rounded-xl border border-[#8B5E3C]/20 bg-white px-3 outline-none focus:border-[#556B2F] disabled:opacity-60"
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-semibold">
                    <span>
                      Precio unitario
                      <span className="block text-xs font-normal text-[#1F1F1F]/60">Sugerido {adminMoney(suggested)}</span>
                    </span>
                    <input type="hidden" name="unitPrice" value={suggested.toFixed(2)} />
                    <input name="saleUnitPrice" inputMode="decimal" required disabled={completed}
                      aria-label={`Precio de venta de ${line.product.name}`}
                      value={line.saleUnitPrice ?? suggested.toFixed(2)}
                      onChange={event => {
                        const saleUnitPrice = event.currentTarget.value;
                        setLines(current => current.map(item => saleLineKey(item) === saleLineKey(line) ? { ...item, saleUnitPrice } : item));
                      }}
                      className="h-12 min-w-0 w-full rounded-xl border border-[#8B5E3C]/20 bg-white px-3 outline-none focus:border-[#556B2F] disabled:opacity-60" />
                  </label>
                  <div className="grid gap-2 text-sm font-semibold">
                    <span>Subtotal</span>
                    <output aria-label={`Subtotal de ${line.product.name}`} className="flex min-h-12 items-center">
                      {priced ? adminMoney(priced.subtotal) : "—"}
                    </output>
                  </div>
                  <button
                    type="button"
                    disabled={completed}
                    onClick={() =>
                      setLines((current) =>
                        current.filter((item) => saleLineKey(item) !== saleLineKey(line)),
                      )
                    }
                    className="h-12 justify-self-end rounded-xl border border-[#8B5E3C]/30 px-4 text-sm font-semibold text-[#8B5E3C] transition hover:bg-[#8B5E3C]/10 disabled:opacity-50"
                  >
                    Quitar
                  </button>
                </article>
              );
            })
          )}
        </div>
      </section>

      <section className="rounded-[2rem] border border-[#8B5E3C]/15 bg-white/70 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Pagos</h2>
          <button
            type="button"
            disabled={completed}
            onClick={addPayment}
            className="rounded-full border border-[#556B2F]/30 px-5 py-3 text-sm font-semibold text-[#556B2F] transition hover:bg-[#556B2F]/10 disabled:opacity-50"
          >
            Agregar otro medio
          </button>
        </div>

        <div className="mt-5 grid gap-3">
          {payments.map((payment) => (
            <div key={payment.key} className="grid gap-3 rounded-2xl bg-[#F7F4ED] p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              <label className="grid gap-2 text-sm font-semibold">
                Medio
                <select
                  name="paymentMethod"
                  value={payment.method}
                  disabled={completed}
                  onChange={(event) => updatePayment(payment.key, { method: event.target.value as PaymentLine["method"] })}
                  className="h-12 rounded-2xl border border-[#8B5E3C]/20 bg-white px-4 outline-none focus:border-[#556B2F] disabled:opacity-60"
                >
                  <option value="cash">Efectivo</option>
                  <option value="transfer">Transferencia</option>
                  <option value="debit">Débito</option>
                  <option value="credit">Crédito</option>
                  <option value="qr">QR</option>
                  <option value="other">Otro</option>
                </select>
              </label>
              <label className="grid min-w-0 gap-2 text-sm font-semibold">
                <span>Importe{!manualPayments ? <span className="ml-2 text-xs font-normal text-[#1F1F1F]/60">Automático</span> : null}</span>
                <input
                  name="paymentAmount"
                  required
                  inputMode="decimal"
                  value={payment.amount}
                  disabled={completed}
                  onChange={(event) => updatePayment(payment.key, { amount: event.target.value })}
                  placeholder="0,00"
                  className="h-12 rounded-2xl border border-[#8B5E3C]/20 bg-white px-4 outline-none focus:border-[#556B2F] disabled:opacity-60"
                />
              </label>
              {payments.length > 1 ? (
                <button
                  type="button"
                  disabled={completed}
                  onClick={() => removePayment(payment.key)}
                  className="h-12 rounded-2xl border border-[#8B5E3C]/30 px-4 text-sm font-semibold text-[#8B5E3C] transition hover:bg-[#8B5E3C]/10 disabled:opacity-40"
                >
                  Quitar
                </button>
              ) : null}
                {remaining > 0 && !completed ? (
                  <button
                    type="button"
                    onClick={() => fillRemaining(payment.key)}
                    className="min-h-11 justify-self-end rounded-full border border-[#556B2F]/30 px-4 text-xs font-semibold text-[#556B2F] transition hover:bg-[#556B2F]/10 sm:col-span-full"
                  >
                    Completar con el saldo ({adminMoney(remaining)})
                  </button>
                ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 rounded-[2rem] border border-[#556B2F]/20 bg-[#556B2F]/5 p-5 sm:grid-cols-3">
        <div><span className="text-xs uppercase text-[#1F1F1F]/55">Subtotal</span><strong className="mt-1 block text-xl">{pricing ? adminMoney(pricing.subtotal) : "—"}</strong></div>
        <div><span className="text-xs uppercase text-[#1F1F1F]/55">Descuento</span><output aria-label="Descuento aplicado" className="mt-1 block text-xl font-bold">{pricing ? adminMoney(pricing.discount) : "—"}</output></div>
        <div><span className="text-xs uppercase text-[#1F1F1F]/55">Total</span><output aria-label="Total de la venta" className="mt-1 block text-xl font-bold">{pricing ? adminMoney(total) : "—"}</output></div>
        {manualPayments ? <>
          <div><span className="text-xs uppercase text-[#1F1F1F]/55">Pagado</span><strong className="mt-1 block text-xl">{adminMoney(paid)}</strong></div>
          <div><span className="text-xs uppercase text-[#1F1F1F]/55">Saldo</span><output aria-label="Saldo pendiente" className="mt-1 block text-xl font-bold">{pricing ? adminMoney(remaining) : "—"}</output></div>
        </> : null}
        {paid > 0 && remaining > 0 ? <p className="text-sm font-semibold text-[#8B5E3C] sm:col-span-3">Falta completar el pago. No se registrará la venta ni se descontará stock.</p> : null}
        {invalidPayment ? <p role="alert" className="text-sm font-semibold text-[#8B5E3C] sm:col-span-3">Escribí el importe como 15000 o 15.000,50.</p> : null}
        {priceError ? <p role="alert" className="text-sm font-semibold text-[#8B5E3C] sm:col-span-3">{priceError}</p> : null}
        {overpayment ? <p role="alert" className="text-sm font-semibold text-[#8B5E3C] sm:col-span-3">El importe cobrado supera el total.</p> : null}
      </section>

      {state.status !== "idle" ? (
        <div role={state.status === "error" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${state.status === "error" ? "border-[#8B5E3C]/25 bg-[#8B5E3C]/10 text-[#8B5E3C]" : "border-[#556B2F]/25 bg-[#556B2F]/10 text-[#556B2F]"}`}>
          {state.message}
          {state.orderId ? <Link href={`/admin/ventas/${state.orderId}`} className="ml-2 underline">Ver venta</Link> : null}
        </div>
      ) : null}

      <div className="flex justify-end">
        {completed ? <button type="button" onClick={onNextSale} className="rounded-full bg-[#556B2F] px-7 py-3 font-semibold text-[#F7F4ED]">Registrar otra venta</button> : null}
        <PendingSubmitButton
          pendingLabel="Registrando..."
          disabled={completed || invalidPayment || Boolean(priceError) || lines.length === 0 || total <= 0 || overpayment || remaining > 0 || payments.some((payment) => parseAmount(payment.amount) <= 0)}
          className="rounded-full bg-[#556B2F] px-7 py-3 text-sm font-semibold text-[#F7F4ED] transition hover:bg-[#465826] disabled:cursor-not-allowed disabled:bg-[#1F1F1F]/20 disabled:text-[#1F1F1F]/60"
        >
          Registrar venta
        </PendingSubmitButton>
      </div>
    </form>
  );
}
