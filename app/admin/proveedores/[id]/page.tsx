import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { notFound } from "next/navigation";

import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { SupplierBadge } from "@/components/admin/suppliers/supplier-badge";
import { SupplierStatusForm } from "@/components/admin/suppliers/supplier-status-form";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupplierById, getSupplierPurchaseSummary } from "@/services/suppliers";

const dateFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC" });
const dateTimeFormatter = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" });
const statusLabels = { draft: "Borrador", confirmed: "Confirmada", cancelled: "Cancelada" };
const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface";
const secondary = "inline-flex h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive hover:border-sf-olive/40";

type SupplierDetailPageProps = { params: Promise<{ id: string }> };

export default async function SupplierDetailPage({ params }: SupplierDetailPageProps) {
  await requireAdminSession();
  const { id } = await params;
  const [supplier, purchaseData] = await Promise.all([getSupplierById(id), getSupplierPurchaseSummary(id)]);
  if (!supplier) notFound();
  const { summary, purchases } = purchaseData;

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <Link href="/admin/proveedores" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a proveedores</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-3xl font-semibold tracking-tight">{supplier.name}</h1>
          <p className="mt-1 text-sm text-sf-muted">Registrado el {dateTimeFormatter.format(new Date(supplier.created_at))}{summary.lastPurchaseDate ? ` · Última compra ${dateFormatter.format(new Date(`${summary.lastPurchaseDate}T00:00:00Z`))}` : ""}</p>
          <p className="mt-2"><SupplierBadge active={supplier.is_active} /></p>
        </div>
        <div className="flex flex-wrap items-start gap-2"><Link href={`/admin/proveedores/${supplier.id}/editar`} className={secondary}>Editar</Link><SupplierStatusForm supplierId={supplier.id} isActive={supplier.is_active} /></div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Total confirmado" value={adminMoney(summary.totalPurchased)} />
        <Metric label="Compras registradas" value={String(summary.purchaseCount)} />
        <Metric label="Compras confirmadas" value={String(summary.confirmedPurchaseCount)} />
        <Metric label="Unidades confirmadas" value={String(summary.totalUnits)} />
      </div>

      <h2 className="mt-8 text-lg font-semibold">Contacto</h2>
      <dl className={panel + " mt-3 grid gap-x-6 gap-y-2 p-4 text-sm sm:grid-cols-[auto_1fr]"}>
        <Info label="Contacto" value={supplier.contact_name} />
        <Info label="Email" value={supplier.email} />
        <Info label="Teléfono" value={supplier.phone} />
        <Info label="WhatsApp" value={supplier.whatsapp} />
        <Info label="Dirección" value={supplier.address} />
        <dt className="text-sf-muted">Web</dt><dd className="min-w-0">{supplier.website ? <Link href={supplier.website} target="_blank" rel="noreferrer" className="break-all font-semibold text-sf-olive underline">{supplier.website}</Link> : <span className="text-sf-muted">Sin datos</span>}</dd>
        <dt className="text-sf-muted">Notas</dt><dd className={"whitespace-pre-wrap " + (supplier.notes ? "" : "text-sf-muted")}>{supplier.notes || "Sin notas"}</dd>
      </dl>

      <h2 className="mt-8 text-lg font-semibold">Compras</h2>
      {purchases.length === 0 ? <p className={panel + " mt-3 p-8 text-center text-sm text-sf-muted"}>Este proveedor todavía no tiene compras.</p> : <ul className={panel + " mt-3 overflow-hidden"}>{purchases.map((purchase) => <li key={purchase.id} className="border-t border-sf-border/70 first:border-t-0"><Link href={`/admin/compras/${purchase.id}`} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{dateFormatter.format(new Date(`${purchase.purchase_date}T00:00:00Z`))}{purchase.supplier_name_snapshot !== supplier.name ? <span className="font-normal text-sf-muted"> · registrada como {purchase.supplier_name_snapshot}</span> : null}</span>
          <span className="mt-0.5 block break-words text-sm text-sf-muted">Subtotal {adminMoney(Number(purchase.supplier_subtotal))} · Envío {adminMoney(Number(purchase.shipping_cost))} · {purchase.total_units} unidades</span>
          <span className="mt-1.5 flex text-xs"><span className="rounded-full bg-sf-olive-soft px-2.5 py-0.5 font-semibold text-sf-deep">{statusLabels[purchase.status]}</span></span>
        </span>
        <span className="shrink-0 font-semibold">{adminMoney(Number(purchase.total_cost))}</span>
        <AdminIcon name="chevron" className="size-4 shrink-0 -rotate-90 text-sf-muted transition-transform group-hover:translate-x-0.5" />
      </Link></li>)}</ul>}
    </section>
  </main>;
}

function Info({ label, value }: { label: string; value: string | null }) {
  return <><dt className="text-sf-muted">{label}</dt><dd className={"break-words " + (value ? "font-semibold" : "text-sf-muted")}>{value || "Sin datos"}</dd></>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <section className={panel + " p-4 sm:p-5"}><h2 className="text-sm text-sf-muted">{label}</h2><p className="mt-2 break-words text-2xl font-semibold tracking-tight sm:text-3xl">{value}</p></section>;
}
