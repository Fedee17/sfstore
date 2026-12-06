import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { notFound } from "next/navigation";

import { AdminNav } from "@/components/admin/admin-nav";
import { SupplierStatusForm } from "@/components/admin/suppliers/supplier-status-form";
import { requireAdminSession } from "@/lib/admin-session";
import {
  getSupplierById,
  getSupplierPurchaseSummary,
} from "@/services/suppliers";

const dateFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC" });
const dateTimeFormatter = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
});
const statusLabels = {
  draft: "Borrador",
  confirmed: "Confirmada",
  cancelled: "Cancelada",
};

type SupplierDetailPageProps = { params: Promise<{ id: string }> };

export default async function SupplierDetailPage({ params }: SupplierDetailPageProps) {
  await requireAdminSession();
  const { id } = await params;
  const [supplier, purchaseData] = await Promise.all([
    getSupplierById(id),
    getSupplierPurchaseSummary(id),
  ]);

  if (!supplier) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <Link href="/admin/proveedores" className="text-sm font-semibold text-sf-brown">Volver a proveedores</Link>
        <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${supplier.is_active ? "bg-sf-olive/10 text-sf-olive" : "bg-sf-heading/10 text-sf-heading/60"}`}>{supplier.is_active ? "Activo" : "Inactivo"}</span>
            <h1 className="mt-3 break-words text-4xl font-semibold">{supplier.name}</h1>
            <p className="mt-2 text-sm text-sf-heading/60">Registrado el {dateTimeFormatter.format(new Date(supplier.created_at))}</p>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <Link href={`/admin/proveedores/${supplier.id}/editar`} className="rounded-full border border-sf-olive/30 px-5 py-3 text-sm font-semibold text-sf-olive transition hover:bg-sf-olive/10">Editar</Link>
            <SupplierStatusForm supplierId={supplier.id} isActive={supplier.is_active} />
          </div>
        </div>

        <section className="mt-8 grid gap-4 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-6 shadow-sm sm:grid-cols-2">
          <Info label="Contacto" value={supplier.contact_name} />
          <Info label="Email" value={supplier.email} />
          <Info label="Teléfono" value={supplier.phone} />
          <Info label="WhatsApp" value={supplier.whatsapp} />
          <Info label="Dirección" value={supplier.address} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">Website</p>
            {supplier.website ? <Link href={supplier.website} target="_blank" rel="noreferrer" className="mt-1 block break-all font-medium text-sf-olive underline">{supplier.website}</Link> : <p className="mt-1 text-sf-heading/45">Sin datos</p>}
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">Notas</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-sf-heading/70">{supplier.notes || "Sin notas"}</p>
          </div>
        </section>

        <section className="mt-6 grid gap-4 sm:grid-cols-4">
          <Metric label="Compras registradas" value={String(purchaseData.summary.purchaseCount)} />
          <Metric label="Compras confirmadas" value={String(purchaseData.summary.confirmedPurchaseCount)} />
          <Metric label="Total confirmado" value={adminMoney(purchaseData.summary.totalPurchased)} />
          <Metric label="Unidades confirmadas" value={String(purchaseData.summary.totalUnits)} />
        </section>

        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold">Compras asociadas</h2>
              <p className="mt-1 text-sm text-sf-heading/60">Historial ordenado desde la compra más reciente.</p>
            </div>
            {purchaseData.summary.lastPurchaseDate ? <p className="text-sm text-sf-heading/60">Ultima compra: {dateFormatter.format(new Date(`${purchaseData.summary.lastPurchaseDate}T00:00:00Z`))}</p> : null}
          </div>

          {purchaseData.purchases.length === 0 ? (
            <div className="mt-5 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-6 text-center shadow-sm">Este proveedor todavía no tiene compras.</div>
          ) : (
            <div className="mt-5 grid gap-3">
              {purchaseData.purchases.map((purchase) => (
                <article key={purchase.id} className="grid gap-3 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-sf-olive/10 px-3 py-1 text-xs font-semibold text-sf-olive">{statusLabels[purchase.status]}</span>
                      <span className="text-xs text-sf-heading/50">{dateFormatter.format(new Date(`${purchase.purchase_date}T00:00:00Z`))}</span>
                    </div>
                    <p className="mt-2 text-sm text-sf-heading/70">Subtotal {adminMoney(Number(purchase.supplier_subtotal))} · Envio {adminMoney(Number(purchase.shipping_cost))} · Total {adminMoney(Number(purchase.total_cost))} · {purchase.total_units} unidades</p>
                    <p className="mt-1 text-xs text-sf-heading/45">Nombre registrado: {purchase.supplier_name_snapshot}</p>
                  </div>
                  <Link href={`/admin/compras/${purchase.id}`} className="rounded-full border border-sf-brown/30 px-5 py-3 text-center text-sm font-semibold text-sf-brown transition hover:border-sf-olive hover:text-sf-olive">Ver compra</Link>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-sf-brown">{label}</p>
      <p className="mt-1 break-words font-medium">{value || "Sin datos"}</p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-sf-olive/20 bg-sf-olive/5 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-sf-olive">{label}</p>
      <p className="mt-2 break-words text-xl font-semibold">{value}</p>
    </div>
  );
}
