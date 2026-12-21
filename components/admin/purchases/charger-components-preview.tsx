import type { ChargerComponentPlan } from "@/lib/purchases/charger-components";
import { adminMoneyFromCents } from "@/lib/admin/money";

const labels: Record<string, string> = { head: "Cabezales nuevos", "cable-c-c": "Cable USB-C a USB-C", "cable-c-lightning": "Cable USB-C a Lightning", other: "Vapers" };
const fold = "border-t border-sf-border [&[open]>summary_svg]:rotate-180";
const summary = "flex min-h-14 cursor-pointer list-none items-center gap-3 px-1 font-semibold focus-visible:outline-2 focus-visible:outline-sf-olive [&::-webkit-details-marker]:hidden";
const chevron = <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0 text-sf-muted transition-transform motion-reduce:transition-none"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const signed = (cents: number) => (cents > 0 ? "+ " : cents < 0 ? "− " : "") + adminMoneyFromCents(Math.abs(cents));
const whole = (cents: number) => adminMoneyFromCents(Math.round(cents / 100) * 100);

function Rows({ rows }: { rows: [string, string][] }) {
  return <dl>{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-b border-sf-border/70 px-1 py-2.5"><dt className="text-sf-muted">{label}</dt><dd className="text-right font-semibold tabular-nums">{value}</dd></div>)}</dl>;
}

/** «Cuánto costó cada pieza»: one fold per piece, the difference with the purchase, and the fine print folded. Read only. */
export function ChargerComponentsPreview({ plan }: { plan: ChargerComponentPlan }) {
  const heads = plan.lines.find(line => line.key === "head");
  return <div aria-label="Cuánto costó cada pieza">
    <p className="mt-5 rounded-2xl bg-sf-warning-soft px-4 py-3 font-medium text-sf-warning">Es sólo una cuenta: no cambia la compra, el stock, los costos ni los precios de venta.</p>
    <div className="mt-6 border-b border-sf-border">{plan.lines.map(line => <details key={line.key} className={fold}>
      <summary className={summary}><span className="min-w-0 flex-1">{labels[line.key] ?? line.key}</span><span className="font-normal text-sf-muted tabular-nums">{line.quantity} a {whole(line.unit)}</span>{chevron}</summary>
      <div className="pb-5"><Rows rows={[
        ["Parte del costo del proveedor", adminMoneyFromCents(line.supplier)],
        ["Envío que le toca", adminMoneyFromCents(line.shipping)],
        ["Total exacto", adminMoneyFromCents(line.total)],
        ["Costo de cada una, redondeado", adminMoneyFromCents(line.unit)],
        ["Diferencia por redondeo", signed(line.residual)],
      ]} /></div>
    </details>)}</div>
    <p className="mt-4 text-[.9375rem] text-sf-muted">La mitad del costo del cargador va al cabezal y la otra mitad al cable. El envío de {adminMoneyFromCents(plan.original.shipping)} se reparte una sola vez entre {plan.physicalPieces} piezas: {heads?.quantity ?? 20} cabezales, {heads?.quantity ?? 20} cables y {plan.original.other.quantity} vapers.</p>

    <h2 className="mt-8 text-xl font-semibold tracking-tight">Diferencia con la compra</h2>
    <dl className="mt-2">{([
      [`Cargadores: de ${adminMoneyFromCents(plan.original.source.total)} a ${adminMoneyFromCents(plan.componentTotal)}`, signed(plan.componentReclassification)],
      [`Vapers: de ${adminMoneyFromCents(plan.original.other.total)} a ${adminMoneyFromCents(plan.otherTotal)}`, signed(plan.otherReclassification)],
      ["Total, no cambia", adminMoneyFromCents(plan.original.total)],
    ] as const).map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-b border-sf-border/70 py-2.5"><dt className="text-sf-muted">{label}</dt><dd className="text-right font-semibold tabular-nums">{value}</dd></div>)}</dl>
    <p className="mt-3 text-[.9375rem] text-sf-muted">No es un gasto nuevo. La compra sigue con sus {plan.original.totalUnits} unidades y sus importes originales.</p>

    <details className={fold + " mt-8 border-b"}>
      <summary className={summary}><span>Redondeos e historial</span>{chevron}</summary>
      <div className="pb-5">
        <Rows rows={[["Redondeo en la compra original", signed(plan.originalUnitResidual)], ["Redondeo por pieza", signed(plan.unitResidual)]]} />
        <div className="mt-3 space-y-2 px-1 text-[.9375rem] text-sf-muted">
          <p>El redondeo es el total menos el costo redondeado por las unidades. Queda anotado: no se suma al envío ni a los precios.</p>
          <p>El cabezal queda con 21 unidades: 1 anterior, que conserva su costo, y 20 nuevas.</p>
          <p>Antes de separar en piezas se revisan movimientos, reservas, costo y que sigan los {plan.original.other.quantity} vapers. Si algo cambió, se frena sin tocar costos anteriores.</p>
          <p>Separarla necesita una autorización aparte. Desde acá no se guarda nada.</p>
          <p className="break-all">Código de esta cuenta: {plan.fingerprint}</p>
        </div>
      </div>
    </details>
  </div>;
}
