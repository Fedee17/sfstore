"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { updateSupplierAdminAction, type SupplierActionState } from "@/app/admin/proveedores/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { CopiedText, useCopy } from "@/components/admin/consulta/use-copy";
import { supplierFormData, supplierValues } from "@/components/admin/suppliers/supplier-form-panel";
import type { ContactAction } from "@/lib/suppliers/contact-links";
import type { Supplier } from "@/services/suppliers";

const IDLE: SupplierActionState = { status: "idle", message: "" };

/**
 * How to reach the supplier, first thing in its window: the number in large type and one button per way that can open
 * safely. With nothing saved, the WhatsApp is asked for right here.
 */
export function SupplierContact({ supplier, number, actions, warning, ask }: { supplier: Supplier; number: string | null; actions: ContactAction[]; warning: string | null; ask: boolean }) {
  const { copied, copy } = useCopy();
  const [whatsapp, setWhatsapp] = useState("");
  const [state, save, saving] = useActionState(updateSupplierAdminAction, IDLE);

  if (!number) return <form className="mt-6 flex max-w-[460px] items-end gap-2.5" onSubmit={event => {
    event.preventDefault();
    if (whatsapp.trim()) startTransition(() => save(supplierFormData({ ...supplierValues(supplier), whatsapp }, supplier.id)));
  }}>
    <label className="grid min-w-0 flex-1 gap-1.5 font-semibold">WhatsApp de {supplier.contact_name || supplier.name}
      <input value={whatsapp} required inputMode="tel" autoComplete="off" autoFocus={ask} onChange={event => setWhatsapp(event.target.value)} className={adminUi.field} />
    </label>
    <button type="submit" disabled={saving} className={adminUi.primary}>{saving ? "Guardando..." : "Guardar"}</button>
    {state.status === "error" ? <p role="alert" className="basis-full font-semibold text-sf-danger">{state.message}</p> : null}
  </form>;

  return <div className="mt-6">
    {supplier.contact_name ? <p className="text-[1.0625rem] font-semibold wrap-anywhere">{supplier.contact_name}</p> : null}
    <p className="text-[1.875rem] leading-tight font-bold tracking-[-.02em] tabular-nums wrap-anywhere">{number}</p>
    {warning ? <p className="mt-1 text-sm font-semibold text-sf-warning">{warning}</p> : null}
    <div className="mt-4 flex flex-wrap gap-2.5">
      {actions.map((action, index) => <Link key={action.label} href={action.href} prefetch={false} {...(action.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className={(index === 0 ? adminUi.primary : adminUi.secondary) + " max-[460px]:flex-auto" + (index === 0 ? " max-[460px]:basis-full" : "")}>{action.label}</Link>)}
      <button type="button" onClick={() => copy("numero", number)} className={adminUi.secondary + " max-[460px]:flex-auto"}>Copiar</button>
    </div>
    <CopiedText id="numero" copied={copied} />
  </div>;
}
