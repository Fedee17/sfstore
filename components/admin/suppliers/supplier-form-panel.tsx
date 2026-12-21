"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import type { SupplierActionState } from "@/app/admin/proveedores/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { cleanSupplierName, normalizeSupplierName } from "@/lib/purchases/supplier";
import type { Supplier } from "@/services/suppliers";

export type SupplierValues = { name: string; contactName: string; whatsapp: string; phone: string; email: string; website: string; address: string; notes: string; isActive: boolean };
export type SupplierName = { id: string; normalized_name: string };
type Action = (state: SupplierActionState, formData: FormData) => Promise<SupplierActionState>;

const IDLE: SupplierActionState = { status: "idle", message: "" };
const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";

export function supplierValues(supplier?: Supplier): SupplierValues {
  return {
    name: supplier?.name ?? "", contactName: supplier?.contact_name ?? "", whatsapp: supplier?.whatsapp ?? "", phone: supplier?.phone ?? "",
    email: supplier?.email ?? "", website: supplier?.website ?? "", address: supplier?.address ?? "", notes: supplier?.notes ?? "", isActive: supplier?.is_active ?? true,
  };
}

/** What the supplier actions read. The web gets its `https://` when the owner typed only the address. */
export function supplierFormData(values: SupplierValues, supplierId?: string) {
  const form = new FormData();
  if (supplierId) form.set("supplierId", supplierId);
  const website = values.website.trim();
  for (const key of ["name", "contactName", "whatsapp", "phone", "email", "address", "notes"] as const) form.set(key, values[key]);
  form.set("website", website && !/^[a-z][a-z\d+.-]*:/i.test(website) ? "https://" + website : website);
  if (values.isActive) form.set("isActive", "on");
  return form;
}

/** The draft of the supplier form lives with the window, so closing the panel never loses it. */
export function useSupplierDraft(supplier?: Supplier) {
  const [draft, setDraft] = useState<Partial<SupplierValues>>({});
  const base = supplierValues(supplier);
  const values = { ...base, ...draft };
  const dirty = (Object.keys(draft) as (keyof SupplierValues)[]).some(key => draft[key] !== base[key]);
  return { values, dirty, set: (next: Partial<SupplierValues>) => setDraft(current => ({ ...current, ...next })), discard: () => setDraft({}) };
}
export type SupplierDraft = ReturnType<typeof useSupplierDraft>;

/** Shown when the panel was closed with changes: they are kept until the owner goes on or discards them. */
export function UnsavedNote({ text, onResume, onDiscard }: { text: string; onResume: () => void; onDiscard: () => void }) {
  return <div role="status" className={adminUi.note + " mt-5 flex flex-wrap items-center gap-x-5 py-1"}>
    <span className="mr-auto py-2.5">{text}</span>
    <button type="button" onClick={onResume} className={adminUi.link}>Seguir</button>
    <button type="button" onClick={onDiscard} className={adminUi.link}>Descartar</button>
  </div>;
}

/** Which field an error of the server speaks about, to take the owner there. */
function fieldOf(message: string): keyof SupplierValues | null {
  if (/nombre/i.test(message)) return "name";
  if (/email/i.test(message)) return "email";
  if (/web/i.test(message)) return "website";
  return null;
}

/**
 * One panel to create and edit a supplier (owner approval 19/12/2026): name, WhatsApp and contact in sight, the rest
 * under «Más datos» with what is filled in its summary. The repeated name is warned while typing.
 */
export function SupplierFormPanel({ supplier, names, draft, open, action, onClose, onSaved }: {
  supplier?: Supplier;
  names: SupplierName[];
  draft: SupplierDraft;
  open: boolean;
  action: Action;
  onClose: () => void;
  onSaved: (state: SupplierActionState) => void;
}) {
  const id = supplier ? "proveedor-editar" : "proveedor-nuevo";
  const form = useRef<HTMLFormElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [error, setError] = useState("");
  const [, dispatch, pending] = useActionState(async (previous: SupplierActionState, data: FormData) => {
    const result = await action(previous, data);
    if (result.status === "success") { draft.discard(); onSaved(result); }
    else { setError(result.message); focusField(fieldOf(result.message)); }
    return result;
  }, IDLE);
  const { values, set } = draft;
  // The name is what is typed first: the panel opens with the cursor there.
  useEffect(() => { if (open) (form.current?.elements.namedItem("name") as HTMLInputElement | null)?.focus(); }, [open]);

  const normalized = normalizeSupplierName(values.name);
  const repeated = Boolean(normalized) && names.some(row => row.id !== supplier?.id && row.normalized_name === normalized);
  const renamed = Boolean(supplier && normalized && cleanSupplierName(values.name) !== supplier.name);
  const filled = ([["teléfono", values.phone], ["email", values.email], ["web", values.website], ["dirección", values.address], ["notas", values.notes]] as const).filter(([, value]) => value.trim()).map(([text]) => text);

  function focusField(field: keyof SupplierValues | null) {
    if (!field) return;
    if (["email", "website"].includes(field)) setMoreOpen(true);
    setTimeout(() => (form.current?.elements.namedItem(field) as HTMLElement | null)?.focus());
  }
  function submit() {
    if (repeated) { setError("Ya existe un proveedor con ese nombre."); focusField("name"); return; }
    setError("");
    startTransition(() => dispatch(supplierFormData(values, supplier?.id)));
  }
  const change = (next: Partial<SupplierValues>) => { set(next); setError(""); };
  const field = (name: keyof Omit<SupplierValues, "isActive" | "notes">, text: string, extra: { inputMode?: "tel" | "email" | "url"; type?: string } = {}): ReactNode =>
    <label className={label}>{text}<input name={name} value={values[name]} type={extra.type ?? "text"} inputMode={extra.inputMode} autoComplete="off"
      aria-invalid={error && fieldOf(error) === name ? true : undefined} onChange={event => change({ [name]: event.target.value })} className={adminUi.field} /></label>;

  const footer = <>
    {error ? <p role="alert" className="basis-full font-semibold text-sf-danger">{error}</p> : null}
    <button type="button" onClick={() => { draft.discard(); setError(""); onClose(); }} className={adminUi.secondary}>Cancelar</button>
    <button type="submit" form={`${id}-form`} disabled={pending} className={adminUi.primary}>{pending ? "Guardando..." : "Guardar"}</button>
  </>;

  return <SidePanel id={id} title={supplier ? "Editar proveedor" : "Nuevo proveedor"} open={open} onClose={onClose} footer={footer}>
    <form id={`${id}-form`} ref={form} noValidate onSubmit={event => { event.preventDefault(); submit(); }} className="grid gap-4">
      <label className={label}>Nombre
        <input name="name" value={values.name} autoComplete="off" aria-describedby={`${id}-name-note`} aria-invalid={repeated || (error && fieldOf(error) === "name") ? true : undefined}
          onChange={event => change({ name: event.target.value })} className={adminUi.field} />
        <span id={`${id}-name-note`} aria-live="polite" className={"text-sm " + (repeated ? "font-semibold text-sf-danger" : "font-normal text-sf-muted")}>
          {repeated ? "Ya existe un proveedor con ese nombre." : renamed ? "Las compras anteriores conservan el nombre con que se registraron." : ""}
        </span>
      </label>
      {field("whatsapp", "WhatsApp", { inputMode: "tel" })}
      {field("contactName", "Persona de contacto")}
      <details open={moreOpen} onToggle={event => setMoreOpen(event.currentTarget.open)} className="border-y border-sf-border">
        <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-sf-olive select-none focus-visible:outline-2 focus-visible:outline-sf-olive">
          Más datos <span className="min-w-0 truncate font-normal text-sf-muted">{filled.length ? filled.join(", ") : "sin cargar"}</span>
        </summary>
        <div className="grid gap-4 pb-4">
          {field("phone", "Otro teléfono", { inputMode: "tel" })}
          {field("email", "Email", { type: "email", inputMode: "email" })}
          {field("website", "Web", { inputMode: "url" })}
          {field("address", "Dirección")}
          <label className={label}>Notas<textarea name="notes" rows={4} value={values.notes} onChange={event => change({ notes: event.target.value })} className={adminUi.field + " py-2.5"} /></label>
        </div>
      </details>
      {supplier ? <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" name="isActive" checked={values.isActive} onChange={event => change({ isActive: event.target.checked })} className="size-5 accent-sf-olive" />Proveedor activo</label> : null}
    </form>
  </SidePanel>;
}
