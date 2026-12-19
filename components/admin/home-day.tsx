"use client";

import Link from "next/link";
import { useRef } from "react";
import { adminMoneyFromCents } from "@/lib/admin/money";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";

const methodLabels: Record<string, string> = { cash: "Efectivo", transfer: "Transferencia", debit: "Débito", credit: "Crédito", card: "Tarjeta", qr: "QR", other: "Otro" };
const count = (value: number, one: string, many: string) => value + " " + (value === 1 ? one : many);

export type HomeDayData = {
  month: string;
  confirmedCents: number;
  confirmedCount: number;
  receiptsCents: number;
  methods: readonly { method: string; amountCents: number }[];
  pendingMonthCents: number;
  pendingMonthCount: number;
  undatedMonthCents: number;
  provisional: boolean;
};

/** The day in one sentence. Every amount opens the same panel with where it comes from. */
export function HomeDay({ data }: { data: HomeDayData }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = () => dialog.current?.showModal();
  const amount = (text: string) => <button type="button" onClick={open} className="rounded-md font-bold text-sf-highlight tabular-nums underline decoration-sf-highlight/40 decoration-2 underline-offset-[5px] hover:decoration-sf-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-highlight">{text}</button>;
  const sold = amount(adminMoneyFromCents(data.confirmedCents)), received = amount(adminMoneyFromCents(data.receiptsCents));
  return <>
    <p className="max-w-[22em] text-lg leading-normal text-pretty text-sf-on-deep lg:text-[1.3125rem]">
      {data.confirmedCount > 0
        ? <>Hoy vendiste {sold} en {count(data.confirmedCount, "venta pagada", "ventas pagadas")} y {data.receiptsCents > 0 ? <>cobraste {received}</> : "todavía no cobraste nada"}.</>
        : data.receiptsCents > 0 ? <>Hoy cobraste {received} y todavía no hay ventas pagadas.</> : "Todavía no hay ventas pagadas ni cobros hoy."}
      {" "}De este mes {data.pendingMonthCents > 0 ? <>falta cobrar {amount(adminMoneyFromCents(data.pendingMonthCents))}</> : amount("no falta cobrar nada")}.
    </p>
    {data.undatedMonthCents > 0 ? <p role="note" className="mt-3 max-w-[27em] font-medium text-sf-sand">Hay {adminMoneyFromCents(data.undatedMonthCents)} aprobados sin fecha este mes. No están sumados en lo cobrado hoy.</p> : null}
    <dialog ref={dialog} aria-labelledby="home-money-title" className={adminUi.panel} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-money-title" className="text-2xl font-semibold tracking-tight">La plata de hoy</h2>
        <button type="button" aria-label="Cerrar" onClick={() => dialog.current?.close()} className="grid size-11 place-items-center rounded-xl text-sf-muted hover:bg-sf-olive-soft/60 focus-visible:outline-2 focus-visible:outline-sf-olive"><AdminIcon name="close" /></button>
      </div>
      <section className="mt-6">
        <h3 className={adminUi.subtitle}>Vendido: {adminMoneyFromCents(data.confirmedCents)}</h3>
        <p className="mt-1 text-sf-muted">{count(data.confirmedCount, "venta confirmada, ya pagada", "ventas confirmadas, ya pagadas")}</p>
      </section>
      <section className="mt-8">
        <h3 className={adminUi.subtitle}>Cobrado: {adminMoneyFromCents(data.receiptsCents)}</h3>
        {data.methods.length ? <dl className="mt-2">{data.methods.map(row => <div key={row.method} className="flex justify-between gap-4 border-b border-sf-border py-3"><dt className="text-sf-muted">{methodLabels[row.method] ?? row.method}</dt><dd className="font-semibold tabular-nums">{adminMoneyFromCents(row.amountCents)}</dd></div>)}</dl> : <p className="mt-1 text-sf-muted">Sin cobros con fecha de hoy</p>}
        <p className="mt-3 text-sm text-sf-muted">No es la ganancia ni la caja: no descuenta devoluciones.{data.provisional ? " Las ventas de prueba conocidas no se cuentan." : ""}</p>
      </section>
      <section className="mt-8">
        <h3 className={adminUi.subtitle}>Falta cobrar este mes: {adminMoneyFromCents(data.pendingMonthCents)}</h3>
        <p className="mt-1 text-sf-muted">{count(data.pendingMonthCount, "venta con saldo", "ventas con saldo")}</p>
      </section>
      <div className="mt-8 flex flex-wrap gap-2.5">
        <Link href="/admin/ventas" className={adminUi.secondary}>Ver ventas</Link>
        <Link href={"/admin/analytics?month=" + data.month} className={adminUi.secondary}>Ver informe del mes</Link>
      </div>
    </dialog>
  </>;
}
