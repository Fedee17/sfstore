"use client";

import { useState, type ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { adminMoneyText, parseAdminMoneyInput } from "@/lib/products/admin-price-calculation";
import { AmountField, paymentLabel } from "./price-preview-fields";
import { makePricePreview, methodShortName, money, profitTarget, readCosts, type PricePair, type PricePreview, type ProfitInput } from "./price-preview-model";

type Props = {
  purchase: string;
  onPurchaseChange: (value: string) => void;
  /** The form's own cost input; without it the calculator shows its own field. */
  cost?: ReactNode;
  /** Prices written in the form: the calculator tells what each one leaves. */
  prices?: PricePair;
  current?: { list: bigint; cash?: bigint };
  onApply: (prices: PricePair) => void;
  onKeep: () => void;
  /** Contado and lista fields, between the cost and what they leave. */
  children?: ReactNode;
};

const zero = BigInt(0);

function typedPrice(value: string | undefined) {
  if (!value?.trim()) return undefined;
  try { const cents = parseAdminMoneyInput(value); return cents > zero ? cents : undefined; } catch { return undefined; }
}

function ExpensesAndFees({ preview, costs, acquisition, selling, setAcquisition, setSelling, transferRate, setTransferRate }: {
  preview?: PricePreview;
  costs?: ReturnType<typeof readCosts>;
  acquisition: string;
  selling: string;
  setAcquisition: (value: string) => void;
  setSelling: (value: string) => void;
  transferRate: string;
  setTransferRate: (value: string) => void;
}) {
  const hasExtras = Boolean(acquisition.trim() || selling.trim());
  const results = [...(preview?.cash.results ?? []), ...(preview?.list.results ?? [])];
  return (
    <details className="group border-t border-sf-border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive [&::-webkit-details-marker]:hidden">
        Gastos y comisiones
        <span className="font-normal text-sf-muted">{hasExtras && costs ? `Costo total ${money(costs.total)}` : "Sin gastos extra"}</span>
      </summary>
      <div className="grid gap-4 pb-4 pt-2 text-sm">
        <div className="grid gap-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <AmountField label="Gastos de traerlo" value={acquisition} onChange={setAcquisition} placeholder="Opcional" />
            <AmountField label="Gastos de venta" value={selling} onChange={setSelling} placeholder="Opcional" />
          </div>
          <p className="text-sf-muted">Sumá sólo gastos que no estén en el costo.</p>
        </div>
        {costs && <dl className="grid gap-1">
          <div className="flex flex-wrap justify-between gap-x-3"><dt>Costo con gastos de traerlo</dt><dd>{money(costs.base)}</dd></div>
          <div className="flex flex-wrap justify-between gap-x-3"><dt>Gastos de venta</dt><dd>{money(costs.fixed)}</dd></div>
          <div className="flex flex-wrap justify-between gap-x-3 font-semibold"><dt>Costo total</dt><dd>{money(costs.total)}</dd></div>
        </dl>}
        <div className="sm:max-w-xs">
          <AmountField label="Comisión de transferencia" unit="%" value={transferRate} onChange={setTransferRate} placeholder="Falta la comisión" />
        </div>
        <ul className="grid">
          {results.map(method => {
            const sets = method.id === preview?.list.limitingMethod?.id ? "la que fija la lista"
              : method.id === preview?.cash.limitingMethod?.id ? "la que fija el contado" : undefined;
            return (
              <li key={method.id} className="grid gap-1 border-t border-sf-border py-2 sm:grid-cols-[1fr_auto] sm:gap-4">
                <span><strong>{paymentLabel(method.id, method.label, method.confirmed)}</strong>{sets && <span className="text-sf-muted"> · {sets}</span>}</span>
                <span>Comisión {money(method.feeCents)} · <strong className={method.profitCents < zero ? "text-sf-danger" : undefined}>{method.profitCents < zero ? `Perdés ${money(-method.profitCents)}` : `Te quedan ${money(method.profitCents)}`}</strong></span>
              </li>
            );
          })}
          {!transferRate.trim() && <li className="border-t border-sf-border py-2"><strong>Transferencia</strong> · Falta la comisión</li>}
        </ul>
        <p className="text-sf-muted">Se redondea hacia arriba: a $100 el contado y a $300 la lista.</p>
      </div>
    </details>
  );
}

export function PriceCalculatorPreview({ purchase, onPurchaseChange, cost, prices, current, onApply, onKeep, children }: Props) {
  const [acquisition, setAcquisition] = useState("");
  const [selling, setSelling] = useState("");
  const [profit, setProfit] = useState<ProfitInput>({ unit: "money", value: "15000" });
  const [transferRate, setTransferRate] = useState("");
  const [applied, setApplied] = useState(false);
  let costs: ReturnType<typeof readCosts> | undefined;
  let relatedProfit = "";
  let suggested: PricePreview | undefined;
  let written: PricePreview | undefined;
  let error: string | undefined;
  const typedList = typedPrice(prices?.list);
  const typedCash = typedPrice(prices?.cash);

  try {
    costs = readCosts({ purchase, acquisition, selling });
    const target = profitTarget(costs.total, profit);
    relatedProfit = target.counterpart;
    suggested = makePricePreview({ transferRate, overrides: {} }, costs, target.cents);
    if (typedList !== undefined && typedCash !== undefined) {
      written = makePricePreview({ transferRate, overrides: { list: prices?.list, cash: prices?.cash } }, costs, target.cents);
    }
  } catch (issue) {
    error = issue instanceof Error ? issue.message : "Revisá los importes.";
  }

  const list = suggested?.list.price;
  const cash = suggested?.cash.price;
  const suggestion = list != null && cash != null && list >= cash ? { list, cash } : undefined;
  const sameAsWritten = suggestion && suggestion.list === typedList && suggestion.cash === typedCash;
  const parts = written ? [written.cash.limitingMethod, written.list.limitingMethod].filter(method => method !== undefined) : [];
  const loses = parts.some(method => method.profitCents < zero);
  const net = parts.map(method => `${method.profitCents < zero ? "perdés" : "te quedan"} ${money(method.profitCents < zero ? -method.profitCents : method.profitCents)} en ${methodShortName(method.id)}`).join(" y ");
  const changedByHand = Boolean(current && (typedList !== current.list || typedCash !== current.cash));
  const belowTarget = written && changedByHand && !loses && parts.some(method => method.profitCents < written.profit);

  function apply() {
    if (!suggestion) return;
    onApply({ list: adminMoneyText(suggestion.list), cash: adminMoneyText(suggestion.cash) });
    setApplied(true);
  }

  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        {cost ?? <AmountField label="¿Cuánto te costó?" value={purchase} onChange={onPurchaseChange} />}
        <AmountField label="¿Cuánto querés ganar?" value={profit.unit === "money" ? profit.value : relatedProfit} onChange={value => { setProfit({ unit: "money", value }); setApplied(false); }} />
        <AmountField label="O en % sobre el costo" unit="%" value={profit.unit === "percent" ? profit.value : relatedProfit} onChange={value => { setProfit({ unit: "percent", value }); setApplied(false); }} />
      </div>
      {children}
      <div aria-live="polite" className="grid gap-1 text-sm empty:hidden">
        {error && <p className="font-semibold text-sf-danger">{error} Ejemplo: 15000 o 15.000.</p>}
        {net && <p className={loses ? "font-semibold text-sf-danger" : undefined}>{net.charAt(0).toUpperCase() + net.slice(1)}.</p>}
        {belowTarget && <p className="font-semibold text-sf-danger">Es menos de lo que querías ganar.</p>}
      </div>
      {suggestion && !sameAsWritten && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <p>Para ganar lo que querés: <strong>{money(suggestion.cash)}</strong> contado y <strong>{money(suggestion.list)}</strong> lista.</p>
          <button type="button" onClick={apply} className={adminUi.secondary}>Usar estos precios</button>
        </div>
      )}
      {current && changedByHand && (
        <button type="button" onClick={() => { onKeep(); setApplied(false); }} className={`justify-self-start ${adminUi.link} text-sm`}>Volver a los precios de hoy</button>
      )}
      {applied && sameAsWritten ? <p role="status" className="sr-only">Precios puestos. Se guardan con «Guardar cambios».</p> : null}
      <ExpensesAndFees preview={written ?? suggested} costs={costs} acquisition={acquisition} selling={selling}
        setAcquisition={setAcquisition} setSelling={setSelling} transferRate={transferRate} setTransferRate={setTransferRate} />
    </div>
  );
}
