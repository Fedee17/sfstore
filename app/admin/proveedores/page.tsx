import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";

import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdminSession } from "@/lib/admin-session";
import { listSuppliers } from "@/services/suppliers";

const dateFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC" });

type SuppliersPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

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

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-sf-brown">Admin</p>
            <h1 className="mt-3 text-4xl font-semibold">Proveedores</h1>
            <p className="mt-2 text-sm text-sf-heading/60">Contactos, estado y compras asociadas.</p>
          </div>
          <Link href="/admin/proveedores/nuevo" className="rounded-full bg-sf-olive px-6 py-3 text-center text-sm font-semibold text-sf-on-deep transition hover:bg-sf-olive-strong">Nuevo proveedor</Link>
        </div>

        <form method="get" className="mt-8 grid gap-3 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.35fr)_auto] sm:items-end">
          <label className="grid gap-2 text-sm font-semibold">
            Buscar por nombre
            <input name="q" defaultValue={search} className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 outline-none focus:border-sf-olive" />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Estado
            <select name="active" defaultValue={active} className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-canvas px-4 outline-none focus:border-sf-olive">
              <option value="all">Todos</option>
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
            </select>
          </label>
          <button type="submit" className="h-12 rounded-2xl border border-sf-olive/30 px-5 text-sm font-semibold text-sf-olive transition hover:bg-sf-olive/10">Filtrar</button>
        </form>

        {suppliers.length === 0 ? (
          <div className="mt-8 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-8 text-center shadow-sm">
            <h2 className="text-2xl font-semibold">No hay proveedores para mostrar</h2>
            <p className="mt-2 text-sm text-sf-heading/60">Ajustá los filtros o registrá un proveedor nuevo.</p>
          </div>
        ) : (
          <div className="mt-8 grid gap-4">
            {suppliers.map((supplier) => (
              <article key={supplier.id} className="grid gap-4 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${supplier.is_active ? "bg-sf-olive/10 text-sf-olive" : "bg-sf-heading/10 text-sf-heading/60"}`}>{supplier.is_active ? "Activo" : "Inactivo"}</span>
                    {supplier.lastPurchaseDate ? <span className="text-xs text-sf-heading/50">Ultima compra {dateFormatter.format(new Date(`${supplier.lastPurchaseDate}T00:00:00Z`))}</span> : null}
                  </div>
                  <h2 className="mt-2 break-words text-xl font-semibold">{supplier.name}</h2>
                  {supplier.contact_name || supplier.whatsapp || supplier.phone ? (
                    <p className="mt-1 text-sm text-sf-heading/60">{[supplier.contact_name, supplier.whatsapp ? `WhatsApp ${supplier.whatsapp}` : supplier.phone].filter(Boolean).join(" · ")}</p>
                  ) : null}
                  <p className="mt-2 text-sm text-sf-heading/60">{supplier.purchaseCount} compras registradas · {supplier.confirmedPurchaseCount} confirmadas · Total confirmado {adminMoney(supplier.totalPurchased)}</p>
                </div>
                <Link href={`/admin/proveedores/${supplier.id}`} className="rounded-full border border-sf-brown/30 px-5 py-3 text-center text-sm font-semibold text-sf-brown transition hover:border-sf-olive hover:text-sf-olive">Ver detalle</Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
