"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";

import { adminUi } from "@/components/admin/admin-ui";
import type { AdminCategory } from "@/services/admin";
import { fieldLabel } from "./product-picker";

const box = "mt-3 grid gap-3 rounded-2xl border border-sf-border bg-sf-surface p-3.5 sm:items-end sm:p-[18px]";

/** A short form inside the purchase: Enter creates, the error stays next to the fields. */
function QuickBox({ id, columns, error, onEnter, children }: { id?: string; columns: string; error: string; onEnter: () => void; children: ReactNode }) {
  const enter = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" || event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    onEnter();
  };
  return <div id={id} onKeyDown={enter} className={box + " " + columns}>
    {children}
    {error ? <p role="alert" className="font-semibold text-sf-danger sm:col-span-full">{error}</p> : null}
  </div>;
}

function Actions({ pending, label, onCreate, onCancel }: { pending: boolean; label: string; onCreate: () => void; onCancel: () => void }) {
  return <div className="flex flex-wrap gap-2">
    <button type="button" disabled={pending} onClick={onCreate} className={adminUi.secondary}>{pending ? "Creando..." : label}</button>
    <button type="button" disabled={pending} onClick={onCancel} className={adminUi.secondary}>Cancelar</button>
  </div>;
}

export function NewSupplierForm({ id, pending, serverError, onCreate, onCancel }: {
  id: string; pending: boolean; serverError: string;
  onCreate: (values: { name: string; notes: string }) => void; onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  function create() {
    if (pending) return;
    if (!name.trim()) return setError("Falta el nombre del proveedor.");
    setError("");
    onCreate({ name, notes });
  }
  return <QuickBox id={id} columns="sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" error={error || serverError} onEnter={create}>
    <label className={fieldLabel}>Nombre<input autoFocus autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} className={adminUi.field} /></label>
    <label className={fieldLabel}>Notas (opcional)<input autoComplete="off" value={notes} onChange={(event) => setNotes(event.target.value)} className={adminUi.field} /></label>
    <Actions pending={pending} label="Crear proveedor" onCreate={create} onCancel={onCancel} />
  </QuickBox>;
}

export function NewProductForm({ initialName, initialCategoryId = "", categories, pending, serverError, onCreate, onCancel }: {
  initialName: string; initialCategoryId?: string; categories: AdminCategory[]; pending: boolean; serverError: string;
  onCreate: (values: { name: string; categoryId: string; sku: string }) => void; onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [sku, setSku] = useState("");
  const [error, setError] = useState("");
  function create() {
    if (pending) return;
    if (!name.trim()) return setError("Falta el nombre.");
    if (!categoryId) return setError("Elegí la categoría.");
    setError("");
    onCreate({ name, categoryId, sku });
  }
  return <QuickBox columns="sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]" error={error || serverError} onEnter={create}>
    <label className={fieldLabel}>Nombre del producto<input autoFocus={!initialName} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} className={adminUi.field} /></label>
    <label className={fieldLabel}>Categoría<select autoFocus={Boolean(initialName)} value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={adminUi.field}>
      <option value="">Elegir</option>
      {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select></label>
    <label className={fieldLabel}>Código (opcional)<input autoComplete="off" value={sku} onChange={(event) => setSku(event.target.value)} className={adminUi.field} /></label>
    <Actions pending={pending} label="Crear y agregar" onCreate={create} onCancel={onCancel} />
  </QuickBox>;
}
