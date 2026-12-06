import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";

import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { SupplierBadge } from "@/components/admin/suppliers/supplier-badge";
import { requireAdminSession } from "@/lib/admin-session";
import { listSuppliers } from "@/services/suppliers";

const dateFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC" });
const field = "grid gap-2 text-sm font-semibold", input = "h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal";

type SuppliersPageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function SuppliersPage({ searchParams }: SuppliersPageProps) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const search = firstParam(params.q);
  const activeParam = firstParam(params.active);
  const active = activeParam === "active" || activeParam === "inactive" ? activeParam : "all";
  const suppliers = await listSuppliers({ search, active });

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-semibold tracking-tight">Proveedores</h1><p className="mt-1 text-sm text-sf-muted">Contactos, estado y compras asociadas.</p></div>
        <Link href="/admin/proveedores/nuevo" className="inline-flex h-11 items-center rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Nuevo proveedor</Link>
      </div>
      <form method="get" className="mt-6 grid gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.35fr)_auto] sm:items-end">
        <label className={field}>Buscar por nombre<input name="q" defaultValue={search} className={input} placeholder="Escribí para buscar" /></label>
        <label className={field}>Estado<select name="active" defaultValue={active} className={input}><option value="all">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option></select></label>
        <button type="submit" className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Filtrar</button>
      </form>
      {suppliers.length === 0 ? <p className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">No hay proveedores para este filtro.</p> : <ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">{suppliers.map((supplier) => {
        const contact = [supplier.contact_name, supplier.whatsapp ? `WhatsApp ${supplier.whatsapp}` : supplier.phone].filter(Boolean).join(" · ");
        return <li key={supplier.id} className="border-t border-sf-border/70 first:border-t-0"><Link href={`/admin/proveedores/${supplier.id}`} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive">
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold">{supplier.name}</span>
            {contact ? <span className="mt-0.5 block break-words text-sm text-sf-muted">{contact}</span> : null}
            <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs"><SupplierBadge active={supplier.is_active} /><span className="font-semibold text-sf-muted">{supplier.purchaseCount} {supplier.purchaseCount === 1 ? "compra" : "compras"} · {supplier.confirmedPurchaseCount} {supplier.confirmedPurchaseCount === 1 ? "confirmada" : "confirmadas"}</span>{supplier.lastPurchaseDate ? <span className="text-sf-muted">Última {dateFormatter.format(new Date(`${supplier.lastPurchaseDate}T00:00:00Z`))}</span> : null}</span>
          </span>
          <span className="shrink-0 text-right"><span className="block font-semibold">{adminMoney(supplier.totalPurchased)}</span><span className="block text-xs text-sf-muted">Confirmado</span></span>
          <AdminIcon name="chevron" className="size-4 shrink-0 -rotate-90 text-sf-muted transition-transform group-hover:translate-x-0.5" />
        </Link></li>;
      })}</ul>}
    </section>
  </main>;
}

