"use client";

import Link from "next/link";
import { useActionState } from "react";

import type { SupplierActionState } from "@/app/admin/proveedores/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import type { Supplier } from "@/services/suppliers";

const input = "h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal";
const initialState: SupplierActionState = { status: "idle", message: "" };

export function SupplierForm({
  action,
  supplier,
}: {
  action: (
    state: SupplierActionState,
    formData: FormData,
  ) => Promise<SupplierActionState>;
  supplier?: Supplier;
}) {
  const [state, formAction] = useActionState(action, initialState);

  return (
    <form action={formAction} className="mt-6 grid gap-4">
      {supplier ? <input type="hidden" name="supplierId" value={supplier.id} /> : null}

      <section className="grid gap-4 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5 md:grid-cols-2">
        <label className="grid gap-2 text-sm font-semibold md:col-span-2">
          Nombre
          <input name="name" required defaultValue={supplier?.name ?? ""} autoFocus className={input} />
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Nombre de contacto
          <input name="contactName" defaultValue={supplier?.contact_name ?? ""} className={input} />
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Email
          <input name="email" type="email" defaultValue={supplier?.email ?? ""} className={input} />
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Teléfono
          <input name="phone" inputMode="tel" defaultValue={supplier?.phone ?? ""} className={input} />
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          WhatsApp
          <input name="whatsapp" inputMode="tel" defaultValue={supplier?.whatsapp ?? ""} className={input} />
        </label>
        <label className="grid gap-2 text-sm font-semibold md:col-span-2">
          Web
          <input name="website" type="url" placeholder="https://" defaultValue={supplier?.website ?? ""} className={input} />
        </label>
        <label className="grid gap-2 text-sm font-semibold md:col-span-2">
          Dirección
          <input name="address" defaultValue={supplier?.address ?? ""} className={input} />
        </label>
        <label className="grid gap-2 text-sm font-semibold md:col-span-2">
          Notas
          <textarea name="notes" rows={5} defaultValue={supplier?.notes ?? ""} className="min-w-0 rounded-xl border border-sf-border bg-sf-canvas p-3 font-normal" />
        </label>
        {supplier ? (
          <label className="flex items-center gap-3 text-sm font-semibold md:col-span-2">
            <input name="isActive" type="checkbox" defaultChecked={supplier.is_active} className="size-5 accent-sf-olive" />
            Proveedor activo
          </label>
        ) : null}
      </section>

      {state.status !== "idle" ? (
        <p role={state.status === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${state.status === "error" ? "bg-sf-danger-soft text-sf-danger" : "bg-sf-success-soft text-sf-success"}`}>
          {state.message}
          {state.status === "success" && state.supplierId ? (
            <Link href={`/admin/proveedores/${state.supplierId}`} className="ml-2 underline">Ver proveedor</Link>
          ) : null}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-3">
        <Link href={supplier ? `/admin/proveedores/${supplier.id}` : "/admin/proveedores"} className="inline-flex h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive hover:border-sf-olive/40">Cancelar</Link>
        <PendingSubmitButton pendingLabel="Guardando..." className="inline-flex h-11 items-center rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60">
          Guardar
        </PendingSubmitButton>
      </div>
    </form>
  );
}
