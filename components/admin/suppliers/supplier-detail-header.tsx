"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { setSupplierActiveStatusAction, updateSupplierAdminAction, type SupplierActionState } from "@/app/admin/proveedores/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { SupplierFormPanel, UnsavedNote, useSupplierDraft, type SupplierName } from "@/components/admin/suppliers/supplier-form-panel";
import type { Supplier } from "@/services/suppliers";

const IDLE: SupplierActionState = { status: "idle", message: "" };
const STATUS_FORM = "proveedor-estado";
type Notice = { text: string; error: boolean } | null;

/**
 * Title and actions of a supplier: «Editar» opens the same panel used to create one; «Más» holds «Nueva compra» and
 * the active switch, which an inactive supplier also offers in its notice. Deactivating asks nothing, as before.
 */
export function SupplierDetailHeader({ supplier, names, created }: { supplier: Supplier; names: SupplierName[]; created: boolean }) {
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<Notice>(created ? { text: "Proveedor creado correctamente.", error: false } : null);
  const draft = useSupplierDraft(supplier);
  const [, toggleStatus, switching] = useActionState(async (previous: SupplierActionState, form: FormData) => {
    const result = await setSupplierActiveStatusAction(previous, form);
    setNotice({ text: result.message, error: result.status === "error" });
    return result;
  }, IDLE);
  // «?creado=1» only says it once: a reload does not repeat it.
  useEffect(() => { if (created) window.history.replaceState(null, "", window.location.pathname); }, [created]);

  const statusLabel = switching ? (supplier.is_active ? "Desactivando..." : "Activando...") : supplier.is_active ? "Desactivar proveedor" : "Activar proveedor";
  const menuItem = rowClass + " min-h-12 text-[.9375rem] font-semibold";

  return <>
    <header className="flex flex-wrap items-center gap-2.5">
      <h1 className={adminUi.title + " mr-auto min-w-0 wrap-anywhere max-sm:basis-full"}>{supplier.name}</h1>
      <button type="button" aria-haspopup="dialog" onClick={() => { setNotice(null); setEditing(true); }} className={adminUi.secondary}>Editar</button>
      <details className="relative">
        <summary className={adminUi.secondary + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>Más</summary>
        <ul className={adminUi.list + " absolute right-0 z-10 mt-2 w-64"}>
          {supplier.is_active ? <li className={rowItem}><Link href={`/admin/compras/nueva?proveedor=${encodeURIComponent(supplier.id)}`} className={menuItem}>Nueva compra</Link></li> : null}
          <li className={rowItem}><button type="submit" form={STATUS_FORM} disabled={switching} onClick={event => event.currentTarget.closest("details")?.removeAttribute("open")} className={menuItem}>{statusLabel}</button></li>
        </ul>
      </details>
    </header>
    <form id={STATUS_FORM} action={toggleStatus} hidden>
      <input type="hidden" name="supplierId" value={supplier.id} />
      <input type="hidden" name="isActive" value={String(!supplier.is_active)} />
    </form>

    {supplier.is_active ? null : <div className={adminUi.note + " mt-5 flex flex-wrap items-center gap-x-5 py-1"}>
      <span className="mr-auto py-2.5">Inactivo: no se puede elegir en una compra nueva.</span>
      <button type="submit" form={STATUS_FORM} disabled={switching} className={adminUi.link}>{switching ? "Activando..." : "Activar"}</button>
    </div>}
    {notice ? <p role={notice.error ? "alert" : "status"} className={(notice.error ? dangerNote : "rounded-2xl bg-sf-success-soft px-4 py-3 font-medium text-sf-success") + " mt-5"}>{notice.text}</p> : null}
    {!editing && draft.dirty ? <UnsavedNote text={`Cambios en ${supplier.name} sin guardar.`} onResume={() => setEditing(true)} onDiscard={draft.discard} /> : null}

    <SupplierFormPanel supplier={supplier} names={names} draft={draft} open={editing} action={updateSupplierAdminAction}
      onClose={() => setEditing(false)} onSaved={state => { setEditing(false); setNotice({ text: state.message, error: false }); }} />
  </>;
}
