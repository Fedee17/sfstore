"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useRef, useState } from "react";

import { createStoreSaleAction, type StoreSaleActionState } from "@/app/admin/ventas/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { UnsavedChangesGuard } from "@/components/admin/unsaved-changes-guard";
import { adminMoney } from "@/lib/admin/money";
import { methodLabels } from "@/lib/admin/payment-methods";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { moneyInputText, parseMoneyInputCents } from "@/lib/money-input";
import { commercialLineKey, componentIds, fitsComponentInventory, type CableConnector, type ComponentRecipe } from "@/lib/products/component-combos";
import { calculateEnteredPayments, calculateStoreSalePricing, matchesStoreSaleProduct, parseStoreSaleUnitPrice, type StoreSalePaymentMethod } from "@/lib/store-sales";
import type { StoreSaleProduct } from "@/services/store-sales";

const initialState: StoreSaleActionState = { status: "idle", message: "" };
const RESULTS = 10;
const tiers: { title: string; methods: StoreSalePaymentMethod[] }[] = [
  { title: "Contado", methods: ["cash", "transfer"] },
  { title: "Lista", methods: ["debit", "credit", "qr", "other"] },
];
const isCash = (methods: StoreSalePaymentMethod[]) => methods.every(method => tiers[0].methods.includes(method));
const left = (stock: number) => stock === 1 ? "queda 1" : `quedan ${stock}`;
const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";
const stepButton = "h-11 w-11 text-xl text-sf-olive hover:bg-sf-olive-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive";

type Part = { productId: string; name: string; stock: number };
type Choice = StoreSaleProduct & { comboConnector?: CableConnector; components?: Part[]; productId?: string };
type SaleLine = { comboConnector?: CableConnector; components?: Part[]; product: StoreSaleProduct; quantity: number; saleUnitPrice?: string };
/** `auto`: this part takes whatever is left to collect until an amount is typed in it. */
type PaymentLine = { key: string; method: StoreSalePaymentMethod; amount: string; auto?: boolean };

const saleLineKey = (line: SaleLine) => commercialLineKey(line.product.id, line.comboConnector);
const parseAmount = (value: string) => Number(parseMoneyInputCents(value) ?? BigInt(0)) / 100;
const newPayment = (method: StoreSalePaymentMethod = "cash"): PaymentLine => ({ key: crypto.randomUUID(), method, amount: "" });

export function StoreSaleForm({ products, recipes = [], initialProductId, initialSaleDate }: { products: StoreSaleProduct[]; recipes?: ComponentRecipe[]; initialProductId?: string; initialSaleDate?: string }) {
  const [version, setVersion] = useState(0);
  const router = useRouter();
  return <StoreSaleEntryForm key={version} products={products} recipes={recipes} initialSaleDate={initialSaleDate} initialProductId={version === 0 ? initialProductId : undefined} focusSearch={version > 0}
    onRefresh={() => router.refresh()} onNextSale={() => { router.refresh(); setVersion(current => current + 1); }} />;
}

// Search-result preview: the product's cash price with cash/transfer, its list price otherwise.
function suggestedUnitPrice(product: { price: number | string; cash_price?: number }, methods: string[]) {
  return calculateStoreSalePricing([{ price: Number(product.price), cashPrice: product.cash_price, quantity: 1 }], methods).items[0].unitPrice;
}

function pricingLine(line: SaleLine, manual: boolean) {
  return { price: Number(line.product.price), cashPrice: line.product.cash_price, quantity: line.quantity, isCombo: Boolean(line.comboConnector),
    ...(manual && line.saleUnitPrice !== undefined ? { saleUnitPrice: parseStoreSaleUnitPrice(line.saleUnitPrice) } : {}) };
}

function tryPricing(lines: SaleLine[], methods: string[]) {
  try { return { pricing: calculateStoreSalePricing(lines.map(line => pricingLine(line, true)), methods), error: "" }; }
  catch (error) { return { pricing: null, error: error instanceof Error ? error.message : "Revisá el precio de venta." }; }
}

function StoreSaleEntryForm({ products, recipes, onNextSale, onRefresh, initialProductId, initialSaleDate, focusSearch }: { products: StoreSaleProduct[]; recipes: ComponentRecipe[]; onNextSale: () => void; onRefresh: () => void; initialProductId?: string; initialSaleDate?: string; focusSearch?: boolean }) {
  const [state, action] = useActionState(createStoreSaleAction, initialState);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [storedLines, setLines] = useState<SaleLine[]>(() => {
    const product = products.find(item => item.id === initialProductId && item.unavailableReason === null);
    return product ? [{ product, quantity: 1 }] : [];
  });
  // key: the line whose quantity was touched; without it the notice goes next to the search.
  const [stockError, setStockError] = useState<{ message: string; key?: string }>({ message: "" });
  const [{ rows: paymentRows, manual: split }, setPaymentState] = useState(() => ({ rows: [newPayment()], manual: false }));
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const today = initialSaleDate ?? commercialDate(new Date().toISOString());
  const [saleDate, setSaleDate] = useState(today);
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [marked, setMarked] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const fieldRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const focusField = (key: string) => requestAnimationFrame(() => fieldRefs.current[key]?.focus());

  const choices = useMemo<Choice[]>(() => [...products, ...recipes.flatMap(recipe => (["cc", "lightning"] as const).map((connector): Choice | null => {
    const parts = componentIds(recipe, connector).map(id => products.find(product => product.id === id));
    const offer = recipe.offers[connector];
    if (parts.some(part => !part) || !offer) return null;
    const components = (parts as StoreSaleProduct[]).map(part => ({ productId: part.id, name: part.name, stock: part.stock }));
    return { ...parts[0]!, id: commercialLineKey(recipe.presentation_product, connector), productId: recipe.presentation_product, name: offer.name,
      sku: null, price: offer.listPrice, cash_price: offer.transferPrice, stock: Math.min(...components.map(part => part.stock)),
      unavailableReason: parts.find(part => part!.unavailableReason !== null)?.unavailableReason ?? null, comboConnector: connector, components };
  }).filter((choice): choice is Choice => choice !== null))], [products, recipes]);
  // Prices and stock always come from the last catalogue read, so refreshing them keeps what was already loaded.
  const lines = useMemo(() => storedLines.map(line => {
    const current = choices.find(choice => choice.id === saleLineKey(line));
    return current ? { ...line, product: { ...current, id: line.product.id }, components: current.components } : line;
  }), [storedLines, choices]);

  const found = useMemo(() => choices.filter(product => matchesStoreSaleProduct(product, query)).sort((a, b) => Number(a.unavailableReason !== null) - Number(b.unavailableReason !== null)), [choices, query]);
  const matches = found.slice(0, RESULTS);
  const showResults = searchOpen && query.trim() !== "";
  const active = marked ?? matches.findIndex(product => product.unavailableReason === null);

  const methods = paymentRows.map(payment => payment.method);
  const suggestedPricing = calculateStoreSalePricing(lines.map(line => pricingLine(line, false)), methods);
  const { pricing, error: priceError } = tryPricing(lines, methods);
  const lineErrors = lines.map(line => priceError ? tryPricing([line], methods).error : "");
  const handPriced = lines.some(line => line.saleUnitPrice !== undefined);
  const total = pricing?.total ?? 0;
  const typed = calculateEnteredPayments(paymentRows.filter(payment => !payment.auto).map(payment => ({ method: payment.method, amount: parseAmount(payment.amount) })));
  const rest = Math.max(Math.round((total - typed) * 100) / 100, 0);
  const payments = split
    ? paymentRows.map(payment => payment.auto ? { ...payment, amount: rest > 0 ? moneyInputText(rest) : "" } : payment)
    : [{ ...paymentRows[0], amount: total > 0 ? moneyInputText(total) : "" }];
  const paid = calculateEnteredPayments(payments.map(payment => ({ method: payment.method, amount: parseAmount(payment.amount) })));
  const remaining = split && pricing ? Math.max(Math.round((total - paid) * 100) / 100, 0) : 0;
  const overpayment = split && paid > total && total > 0;
  const invalidPayment = payments.some(payment => payment.amount.trim() !== "" && parseMoneyInputCents(payment.amount) === null);
  const emptyPayment = payments.some(payment => parseAmount(payment.amount) <= 0);
  const validDate = saleDate >= "1900-01-01" && saleDate <= today;

  function applyLines(next: SaleLine[], key?: string) {
    if (!fitsComponentInventory(next.map(line => ({ productId: line.product.id, stock: line.product.stock, quantity: line.quantity, components: line.components })))) {
      const touched = next.find(line => saleLineKey(line) === key) ?? next.at(-1)!;
      setStockError({ key, message: `No alcanza el stock de ${touched.product.name}: ${left(touched.product.stock)} contando todo lo de esta venta.` });
      return;
    }
    setLines(next); setStockError({ message: "" });
  }
  function selectProduct(product: Choice) {
    if (product.unavailableReason !== null) return;
    setSearchOpen(false); setQuery(""); setMarked(null);
    const existing = lines.find(line => saleLineKey(line) === product.id);
    // The touched line goes last, so a shortage names the product that was just added.
    applyLines(existing ? lines.map(line => line === existing ? { ...line, quantity: line.quantity + 1 } : line)
      : [...lines, { product: { ...product, id: product.productId ?? product.id }, quantity: 1, comboConnector: product.comboConnector, components: product.components }], existing ? product.id : undefined);
    searchRef.current?.focus();
  }
  function updateQuantity(key: string, quantity: number) {
    applyLines(lines.map(line => saleLineKey(line) === key ? { ...line, quantity: Math.max(1, Math.trunc(quantity) || 1) } : line), key);
  }
  function removeLine(key: string) {
    setLines(lines.filter(line => saleLineKey(line) !== key)); setStockError({ message: "" });
    searchRef.current?.focus();
  }
  const setPrice = (key: string, saleUnitPrice: string | undefined) => setLines(lines.map(line => saleLineKey(line) === key ? { ...line, saleUnitPrice } : line));
  function moveMark(step: 1 | -1) {
    let next = active + step;
    while (matches[next] && matches[next].unavailableReason !== null) next += step;
    if (matches[next]) setMarked(next);
  }

  const updatePayment = (key: string, patch: Partial<PaymentLine>) => setPaymentState(current => ({ ...current, rows: current.rows.map(payment => payment.key === key ? { ...payment, ...patch } : payment) }));
  const singlePayment = (method: StoreSalePaymentMethod) => setPaymentState({ rows: [newPayment(method)], manual: false });
  function addPayment() {
    const fixed = split ? payments.map(payment => ({ ...payment, auto: false })) : [{ ...paymentRows[0], amount: "" }];
    const added = { ...newPayment(tiers[0].methods.find(method => !methods.includes(method))), auto: true };
    setPaymentState({ manual: true, rows: [...fixed, added] });
    focusField(fixed.at(-1)!.key);
  }
  function removePayment(key: string) {
    const rows = paymentRows.filter(payment => payment.key !== key);
    if (rows.length === 1) return singlePayment(rows[0].method);
    setPaymentState({ manual: true, rows: rows.some(payment => payment.auto) ? rows : rows.map((payment, index) => index === rows.length - 1 ? { ...payment, auto: true } : payment) });
  }

  if (state.status === "success") return <div role="status" className="mx-auto grid max-w-md justify-items-center gap-3 py-12 text-center">
    <h2 className={adminUi.subtitle}>Venta cobrada</h2>
    <p className="text-[2.5rem] leading-none font-bold tracking-[-.04em] tabular-nums lg:text-5xl">{adminMoney(total)}</p>
    <p className="text-sf-muted">{payments.map(payment => split ? `${methodLabels[payment.method]} ${adminMoney(parseAmount(payment.amount))}` : methodLabels[payment.method]).join(" y ")}. El stock ya está actualizado.</p>
    <button type="button" autoFocus onClick={onNextSale} className={adminUi.primary + " mt-3"}>Registrar otra venta</button>
    {state.orderId ? <Link href={`/admin/ventas/${state.orderId}`} className={adminUi.link}>Ver esta venta</Link> : null}
  </div>;

  return <form action={action} className="mt-5 grid items-start gap-x-10 gap-y-7 pb-44 lg:grid-cols-[minmax(0,1fr)_330px] lg:grid-rows-[auto_1fr] lg:pb-0">
    <UnsavedChangesGuard dirty={lines.length > 0 || split || Boolean(customerName || notes)} />
    <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

    <div className="min-w-0">
      <div className="relative" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false); }}>
        <input ref={searchRef} type="search" role="combobox" autoComplete="off" autoFocus={focusSearch} value={query} aria-label="Buscar producto por nombre o código" placeholder="¿Qué se lleva?"
          aria-autocomplete="list" aria-expanded={showResults} aria-controls="sale-results" aria-activedescendant={showResults && active >= 0 ? `sale-result-${active}` : undefined}
          onFocus={() => setSearchOpen(true)} onChange={event => { setQuery(event.target.value); setMarked(null); setSearchOpen(true); }}
          onKeyDown={event => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); moveMark(event.key === "ArrowDown" ? 1 : -1); }
            else if (event.key === "Enter") { event.preventDefault(); if (showResults && matches[active]) selectProduct(matches[active]); }
            else if (event.key === "Escape") setSearchOpen(false);
          }} className={adminUi.field + " min-h-14 text-lg"} />
        {showResults ? <div className="absolute inset-x-0 z-20 mt-1.5 max-h-96 overflow-y-auto rounded-2xl border border-sf-border bg-sf-surface p-1.5 shadow-lg">
          <div id="sale-results" role="listbox" aria-label="Productos encontrados">{matches.map((product, index) => <button key={product.id} id={`sale-result-${index}`} type="button" role="option" tabIndex={-1} aria-selected={index === active}
            disabled={product.unavailableReason !== null} onMouseDown={event => event.preventDefault()} onClick={() => selectProduct(product)}
            className="flex min-h-13 w-full items-center justify-between gap-4 rounded-xl px-3 py-2 text-left transition hover:bg-sf-olive-soft aria-selected:bg-sf-olive-soft disabled:cursor-not-allowed disabled:bg-transparent disabled:text-sf-muted">
            <span className="min-w-0"><span className="block font-semibold">{product.name}</span><span className="block text-sm text-sf-muted">{product.sku ? `${product.sku}, ` : ""}{left(product.stock)}</span></span>
            <span className={"shrink-0 " + (product.unavailableReason ? "max-w-[45%] text-sm" : "font-semibold tabular-nums")}>{product.unavailableReason ?? adminMoney(suggestedUnitPrice(product, methods))}</span>
          </button>)}</div>
          {found.length > RESULTS ? <p className="px-3 py-2.5 text-sm text-sf-muted">Hay más resultados. Seguí escribiendo.</p> : null}
          {found.length ? null : <p className="px-3 py-3 text-sf-muted">No encontré ese producto. Los nuevos se cargan en <Link href="/admin/productos" className="font-semibold text-sf-olive underline underline-offset-4">Productos</Link>.</p>}
        </div> : null}
      </div>
      {stockError.message && !stockError.key ? <p role="alert" className={dangerNote + " mt-3"}>{stockError.message}</p> : null}

      {lines.length ? <ul className="mt-3">{lines.map((line, index) => {
        const key = saleLineKey(line), suggested = suggestedPricing.items[index].unitPrice, priced = pricing?.items[index];
        const byHand = line.saleUnitPrice !== undefined, open = editing === key, problem = lineErrors[index] || (stockError.key === key ? stockError.message : "");
        const cents = byHand ? parseMoneyInputCents(line.saleUnitPrice!) : null;
        return <li key={key} className="border-b border-sf-border py-3.5 last:border-b-0">
          <input type="hidden" name="productId" value={line.product.id} /><input type="hidden" name="comboConnector" value={line.comboConnector ?? ""} />
          <input type="hidden" name="unitPrice" value={suggested.toFixed(2)} />
          {open ? null : <input type="hidden" name="saleUnitPrice" value={line.saleUnitPrice ?? moneyInputText(suggested)} />}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto_6.5rem]">
            <div className="col-span-2 min-w-0 sm:col-span-1"><p className="font-semibold wrap-anywhere">{line.product.name}</p>
              <p className="text-[.9375rem] text-sf-muted tabular-nums">{byHand ? cents === null ? "Precio" : adminMoney(Number(cents) / 100) : adminMoney(suggested)} {byHand ? "a mano" : isCash(methods) ? "contado" : "de lista"}, {left(line.product.stock)}</p>
              <button type="button" aria-expanded={open} onClick={() => { setEditing(open ? null : key); if (!open) focusField(`price:${key}`); }} className={adminUi.link + " text-[.9375rem]"}>{open ? "Cerrar" : "Cambiar precio"}</button></div>
            <div className="flex w-max overflow-hidden rounded-xl border border-sf-border bg-sf-surface">
              <button type="button" aria-label={line.quantity > 1 ? `Uno menos de ${line.product.name}` : `Quitar ${line.product.name}`} onClick={() => line.quantity > 1 ? updateQuantity(key, line.quantity - 1) : removeLine(key)} className={stepButton}>{line.quantity > 1 ? "−" : "×"}</button>
              <input name="quantity" type="number" inputMode="numeric" min="1" max={line.product.stock} step="1" required aria-label={`Cantidad de ${line.product.name}`} value={line.quantity} onFocus={event => event.currentTarget.select()} onChange={event => updateQuantity(key, Number(event.target.value))}
                className="h-11 w-11 bg-transparent text-center font-semibold tabular-nums [appearance:textfield] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive [&::-webkit-inner-spin-button]:appearance-none" />
              <button type="button" aria-label={`Uno más de ${line.product.name}`} onClick={() => updateQuantity(key, line.quantity + 1)} className={stepButton}>+</button>
            </div>
            <output aria-label={`Subtotal de ${line.product.name}`} className="text-right font-semibold whitespace-nowrap tabular-nums">{priced ? adminMoney(priced.subtotal) : "—"}</output>
          </div>
          {open ? <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2">
            <label className={label + " w-40"}>Precio por unidad<input ref={element => { fieldRefs.current[`price:${key}`] = element; }} name="saleUnitPrice" inputMode="decimal" autoComplete="off" required aria-label={`Precio de venta de ${line.product.name}`} aria-invalid={Boolean(lineErrors[index])}
              value={line.saleUnitPrice ?? moneyInputText(suggested)} onChange={event => setPrice(key, event.currentTarget.value)} className={adminUi.field + " tabular-nums"} /></label>
            {byHand ? <button type="button" onClick={() => { setPrice(key, undefined); focusField(`price:${key}`); }} className={adminUi.link}>Volver a {adminMoney(suggested)}</button> : null}
            <button type="button" onClick={() => removeLine(key)} className={adminUi.link + " text-sf-danger"}>Quitar producto</button>
            <p className="basis-full text-[.9375rem] text-sf-muted">{line.components ? "Conjunto: " + line.components.map(part => part.name).join(" + ") : line.product.sku ? "Código " + line.product.sku : "Sin código"}</p>
          </div> : null}
          {problem ? <p role="alert" className="mt-2 font-semibold text-sf-danger">{problem}</p> : null}
        </li>;
      })}</ul> : <p className={adminUi.empty + " mt-4"}>Buscá un producto por nombre o código para empezar.</p>}
    </div>

    <section aria-label="Cómo paga" className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:rounded-2xl lg:border lg:border-sf-border lg:bg-sf-surface lg:p-5">
      {split ? <div className="grid gap-3.5">{payments.map(payment => <div key={payment.key} className="grid grid-cols-[minmax(0,1fr)_7rem_2.75rem] items-end gap-1.5">
        <label className={label}>Medio<select name="paymentMethod" value={payment.method} onChange={event => updatePayment(payment.key, { method: event.target.value as StoreSalePaymentMethod })} className={adminUi.field}>
          {tiers.map(tier => <optgroup key={tier.title} label={tier.title === "Contado" ? "Precio contado" : "Precio de lista"}>{tier.methods.map(method => <option key={method} value={method}>{methodLabels[method]}</option>)}</optgroup>)}
        </select></label>
        <label className={label}>{payment.auto ? "El resto" : "Importe"}<input ref={element => { fieldRefs.current[payment.key] = element; }} name="paymentAmount" required inputMode="decimal" autoComplete="off" placeholder="0" value={payment.amount} aria-invalid={payment.amount.trim() !== "" && parseMoneyInputCents(payment.amount) === null}
          onChange={event => updatePayment(payment.key, { amount: event.target.value, auto: false })} className={adminUi.field + " text-right tabular-nums"} /></label>
        <button type="button" aria-label={`Quitar ${methodLabels[payment.method]}`} onClick={() => removePayment(payment.key)} className="h-12 rounded-xl text-xl text-sf-muted hover:bg-sf-olive-soft">×</button>
      </div>)}</div> : <>
        <input type="hidden" name="paymentMethod" value={payments[0].method} /><input type="hidden" name="paymentAmount" value={payments[0].amount} />
        {tiers.map((tier, index) => {
          const on = tier.methods.includes(methods[0]), tierPricing = on ? null : tryPricing(lines, [tier.methods[0]]).pricing;
          return <div key={tier.title} role="group" aria-labelledby={`sale-tier-${index}`} className={index ? "mt-4 border-t border-sf-border pt-4" : ""}>
            <p id={`sale-tier-${index}`} className={"mb-2.5 flex justify-between gap-3 " + (on ? "font-semibold" : "text-sf-muted")}><span>{tier.title}</span>{lines.length ? <span className="tabular-nums">{on ? handPriced ? "precio a mano" : "precio aplicado" : tierPricing ? adminMoney(tierPricing.total) : "—"}</span> : null}</p>
            <div className="flex flex-wrap gap-1.5">{tier.methods.map(method => <button key={method} type="button" aria-pressed={methods[0] === method} onClick={() => singlePayment(method)} className={adminUi.chip}>{methodLabels[method]}</button>)}</div>
          </div>;
        })}</>}
      <div className="mt-1.5 flex flex-wrap gap-x-5"><button type="button" onClick={addPayment} className={adminUi.link}>{split ? "Agregar otro medio" : "Dividir el pago"}</button>{split ? <button type="button" onClick={() => singlePayment(methods[0])} className={adminUi.link}>Un solo medio</button> : null}</div>

      <div aria-live="polite" className="mt-1 grid gap-2.5">
        {state.status === "error" ? <div role="alert" className={dangerNote}><p>{state.message}</p>{state.orderId ? <Link href={`/admin/ventas/${state.orderId}`} className="inline-flex min-h-11 items-center underline underline-offset-4">Ver venta</Link> : <button type="button" onClick={onRefresh} className="min-h-11 underline underline-offset-4">Actualizar precios y stock</button>}</div> : null}
        {lines.length && !isCash(methods) && methods.some(method => isCash([method])) ? <p className="text-[.9375rem] text-sf-muted">Con una parte en lista, toda la venta va a precio de lista.</p> : null}
        {invalidPayment ? <p role="alert" className="font-semibold text-sf-danger">Escribí el importe como 15000 o 15.000,50.</p>
          : overpayment ? <p role="alert" className="font-semibold text-sf-danger">Sobran {adminMoney(Math.round((paid - total) * 100) / 100)}: lo cobrado supera el total.</p>
          : lines.length && remaining > 0 ? <div className={adminUi.note}><p><strong>Falta cobrar {adminMoney(remaining)}.</strong> Se registra con el pago completo.</p>
            <div className="flex flex-wrap gap-x-4">{payments.map(payment => <button key={payment.key} type="button" onClick={() => updatePayment(payment.key, { amount: moneyInputText(parseAmount(payment.amount) + remaining) })} className="min-h-11 font-semibold underline underline-offset-4">Sumar a {methodLabels[payment.method]}</button>)}
              <Link href="/admin/pedidos/nuevo" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Es una seña: hacer encargo</Link></div></div>
          : split && lines.length && emptyPayment ? <p className="text-[.9375rem] text-sf-muted">Escribí cuánto paga con cada medio.</p> : null}
        {priceError ? <p role="alert" className="font-semibold text-sf-danger">{lineErrors.some(Boolean) ? "Revisá el precio marcado en la venta." : priceError}</p> : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-sf-border bg-sf-surface px-4 pt-2.5 pb-[calc(.75rem+env(safe-area-inset-bottom))] lg:static lg:mt-3 lg:px-0 lg:pt-4 lg:pb-0">
        <div className="flex items-baseline justify-between gap-3"><span className="font-semibold">{!lines.length || handPriced ? "Total" : isCash(methods) ? "Total contado" : "Total de lista"}</span><output aria-label="Total de la venta" className="text-[1.75rem] leading-tight font-bold tracking-[-.03em] tabular-nums">{pricing ? adminMoney(total) : "—"}</output></div>
        {pricing && pricing.discount > 0 ? <p className="text-right text-sm text-sf-muted tabular-nums">Subtotal {adminMoney(pricing.subtotal)}, descuento {adminMoney(pricing.discount)}</p> : null}
        <PendingSubmitButton pendingLabel="Registrando..." disabled={lines.length === 0 || !pricing || total <= 0 || remaining > 0 || overpayment || invalidPayment || emptyPayment || !validDate} className={adminUi.primary + " mt-2.5 w-full"}>Registrar venta</PendingSubmitButton>
      </div>
    </section>

    <div className="min-w-0 lg:col-start-1">
      {saleDate < today && validDate ? <p role="note" className={adminUi.note + " mb-3"}>Venta anterior. Confirmá que no esté registrada: se descuenta del stock de hoy.</p> : null}
      {validDate ? null : <p role="alert" className={dangerNote + " mb-3"}>La fecha tiene que ser hoy o un día anterior.</p>}
      <More title="Fecha, cliente y nota" hint={[saleDate === today ? "hoy" : validDate ? saleDate.split("-").reverse().join("/") : "revisar fecha", customerName.trim(), notes.trim() && "con nota"].filter(Boolean).join(", ")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Fecha de venta<input type="date" name="saleDate" value={saleDate} onChange={event => setSaleDate(event.target.value)} className={adminUi.field} /></label>
          <label className={label}>Cliente<input name="customerName" value={customerName} autoComplete="off" placeholder="Opcional" onChange={event => setCustomerName(event.target.value)} className={adminUi.field} /></label>
          <label className={label + " sm:col-span-2"}>Nota<textarea name="notes" rows={2} value={notes} placeholder="Opcional" onChange={event => setNotes(event.target.value)} className={adminUi.field + " py-3"} /></label>
        </div>
      </More>
    </div>
  </form>;
}
