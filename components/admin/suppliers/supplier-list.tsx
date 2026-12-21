"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createSupplierAdminAction } from "@/app/admin/proveedores/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { rowClass, rowItem, RowFigure } from "@/components/admin/orders/list-parts";
import { SupplierFormPanel, UnsavedNote, useSupplierDraft } from "@/components/admin/suppliers/supplier-form-panel";
import { count, dayText, SupplierTag } from "@/components/admin/suppliers/supplier-parts";
import { adminMoney } from "@/lib/admin/money";
import { normalizeSupplierName } from "@/lib/purchases/supplier";
import type { ContactAction } from "@/lib/suppliers/contact-links";

export type SupplierStatusFilter = "all" | "active" | "inactive";
export type SupplierRow = {
  id: string;
  name: string;
  normalizedName: string;
  contactName: string | null;
  active: boolean;
  draftCount: number;
  confirmedCount: number;
  lastPurchaseDate: string | null;
  totalPurchased: number;
  quick: ContactAction | null;
  hasContact: boolean;
};

const STATUS: [SupplierStatusFilter, string][] = [["all", "Todos"], ["active", "Activos"], ["inactive", "Inactivos"]];

/**
 * The suppliers list (owner approval 19/12/2026): name, who to talk to and when the last purchase was, the total
 * confirmed, and the quickest way to reach each one. Search and status wait behind «Buscar», and the address keeps them.
 */
export function SupplierList({ rows, search: initialSearch, status: initialStatus }: { rows: SupplierRow[]; search: string; status: SupplierStatusFilter }) {
  const router = useRouter();
  const [searching, setSearching] = useState(Boolean(initialSearch) || initialStatus !== "all");
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState(initialStatus);
  const [creating, setCreating] = useState(false);
  const draft = useSupplierDraft();
  const searchInput = useRef<HTMLInputElement>(null);

  function filter(nextSearch: string, nextStatus: SupplierStatusFilter) {
    setSearch(nextSearch);
    setStatus(nextStatus);
    const query = new URLSearchParams();
    if (nextSearch.trim()) query.set("q", nextSearch.trim());
    if (nextStatus !== "all") query.set("active", nextStatus);
    window.history.replaceState(null, "", `/admin/proveedores${query.size ? `?${query}` : ""}`);
  }
  function toggleSearch() {
    if (searching) filter("", "all");
    else setTimeout(() => searchInput.current?.focus());
    setSearching(!searching);
  }

  const wanted = normalizeSupplierName(search);
  const shown = rows.filter(row => row.normalizedName.includes(wanted) && (status === "all" || row.active === (status === "active")));

  return <>
    <header className="flex flex-wrap items-center gap-2.5">
      <h1 className={adminUi.title + " mr-auto"}>Proveedores</h1>
      <button type="button" aria-expanded={searching} aria-controls="proveedores-buscar" onClick={toggleSearch} className={adminUi.secondary}>{searching ? "Cerrar búsqueda" : "Buscar"}</button>
      <button type="button" aria-haspopup="dialog" onClick={() => setCreating(true)} className={adminUi.secondary}>Nuevo proveedor</button>
    </header>

    <div id="proveedores-buscar" hidden={!searching} className="mt-5">
      <label className="grid gap-1.5 font-semibold">Buscar por nombre
        <input ref={searchInput} type="search" value={search} maxLength={100} autoComplete="off" onChange={event => filter(event.target.value, status)} className={adminUi.field} />
      </label>
      <div role="group" aria-label="Estado" className="mt-3 flex flex-wrap gap-2">
        {STATUS.map(([value, text]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => filter(search, value)} className={adminUi.chip}>{text}</button>)}
      </div>
    </div>

    {!creating && draft.dirty ? <UnsavedNote text="Proveedor nuevo sin guardar." onResume={() => setCreating(true)} onDiscard={draft.discard} /> : null}

    {shown.length === 0 ? <div className={adminUi.empty + " mt-6"}>
      <p className="font-semibold text-sf-heading">{rows.length ? "No hay proveedores para este filtro." : "Todavía no hay proveedores"}</p>
      {rows.length ? <button type="button" onClick={() => filter("", "all")} className={adminUi.link}>Quitar filtro</button> : null}
    </div> : <ul className={adminUi.list + " mt-6"}>{shown.map(row => {
      const context = [row.contactName, row.lastPurchaseDate ? `${row.contactName ? "última" : "Última"} compra ${dayText(row.lastPurchaseDate)}` : `${row.contactName ? "sin" : "Sin"} compras`].filter(Boolean).join(" · ");
      return <li key={row.id} className={rowItem + " flex items-center"}>
        <Link href={`/admin/proveedores/${row.id}`} className={rowClass + " flex-1 max-sm:flex-wrap max-sm:gap-y-1"}>
          <span className="min-w-0 flex-1 basis-48">
            <span className="block font-semibold leading-snug wrap-anywhere">{row.name}{row.active ? null : <SupplierTag tone="off">Inactivo</SupplierTag>}{row.draftCount ? <SupplierTag tone="warning">{count(row.draftCount, "borrador", "borradores")}</SupplierTag> : null}</span>
            <span className="block text-sm text-sf-muted wrap-anywhere">{context}</span>
          </span>
          <RowFigure amount={adminMoney(row.totalPurchased)} detail={count(row.confirmedCount, "compra confirmada", "compras confirmadas")} />
        </Link>
        {row.quick ? <Link href={row.quick.href} prefetch={false} {...(row.quick.external ? { target: "_blank", rel: "noopener noreferrer" } : {})} aria-label={`${row.quick.label}: ${row.name}`} className={adminUi.link + " w-24 shrink-0 justify-end pr-3.5 text-right sm:w-36 sm:pr-4"}>{row.quick.label}</Link>
          : row.hasContact ? <span className="w-24 shrink-0 sm:w-36" />
          : <Link href={`/admin/proveedores/${row.id}?cargar=1`} aria-label={`Agregar teléfono de ${row.name}`} className={adminUi.link + " w-24 shrink-0 justify-end pr-3.5 text-right leading-tight sm:w-36 sm:pr-4"}>Agregar teléfono</Link>}
      </li>;
    })}</ul>}

    <SupplierFormPanel names={rows.map(row => ({ id: row.id, normalized_name: row.normalizedName }))} draft={draft} open={creating} action={createSupplierAdminAction}
      onClose={() => setCreating(false)} onSaved={state => { setCreating(false); if (state.supplierId) router.push(`/admin/proveedores/${state.supplierId}?creado=1`); }} />
  </>;
}
