import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { Facts } from "@/components/admin/orders/list-parts";
import { SupplierContact } from "@/components/admin/suppliers/supplier-contact";
import { SupplierDetailHeader } from "@/components/admin/suppliers/supplier-detail-header";
import { SupplierPurchases } from "@/components/admin/suppliers/supplier-purchases";
import { requireAdminSession } from "@/lib/admin-session";
import { supplierContact, websiteHref } from "@/lib/suppliers/contact-links";
import { getSupplierById, getSupplierPurchaseSummary, listSupplierNames } from "@/services/suppliers";

const dateTime = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

type SupplierDetailPageProps = { params: Promise<{ id: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

const Missing = ({ text = "Sin datos" }: { text?: string }) => <span className="text-sf-muted">{text}</span>;

/** A supplier (owner approval 19/12/2026): how to reach them first, then what was bought and the last price paid. */
export default async function SupplierDetailPage({ params, searchParams }: SupplierDetailPageProps) {
  await requireAdminSession();
  const { id } = await params;
  const query = searchParams ? await searchParams : {};
  const [supplier, purchaseData, names] = await Promise.all([getSupplierById(id), getSupplierPurchaseSummary(id), listSupplierNames()]);
  if (!supplier) notFound();
  const { summary, purchases, lastPrices } = purchaseData;
  const contact = supplierContact(supplier);
  const web = websiteHref(supplier.website);
  const missing = ([["contacto", supplier.contact_name], ["WhatsApp", supplier.whatsapp], [supplier.whatsapp ? "otro teléfono" : "teléfono", supplier.phone], ["email", supplier.email], ["dirección", supplier.address], ["web", supplier.website], ["notas", supplier.notes]] as const)
    .filter(([, value]) => !value).map(([text]) => text);

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <Link href="/admin/proveedores" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a proveedores</Link>
      <SupplierDetailHeader supplier={supplier} names={names} created={query.creado === "1"} />
      <SupplierContact supplier={supplier} number={contact.number} actions={contact.actions} warning={contact.warning} ask={query.cargar === "1"} />
      {supplier.notes ? <p className="mt-5 max-w-[62ch] whitespace-pre-wrap wrap-anywhere">{supplier.notes}</p> : null}

      <More title="Todos los datos" hint={missing.length ? `sin ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` y ${missing.length - 3} más` : ""}` : "completos"} className="mt-6 border-b">
        <Facts rows={[
          ["Persona de contacto", supplier.contact_name || <Missing />],
          ["WhatsApp", supplier.whatsapp || <Missing />],
          ["Teléfono", supplier.phone || <Missing />],
          ["Email", supplier.email || <Missing />],
          ["Dirección", supplier.address || <Missing />],
          ["Web", web ? <Link href={web} prefetch={false} target="_blank" rel="noopener noreferrer" className={adminUi.link + " wrap-anywhere"}>{supplier.website}</Link> : supplier.website || <Missing />],
          ["Notas", supplier.notes ? <span className="whitespace-pre-wrap">{supplier.notes}</span> : <Missing text="Sin notas" />],
          ["Registrado", dateTime.format(new Date(supplier.created_at))],
        ]} />
      </More>

      <SupplierPurchases supplierName={supplier.name} purchases={purchases} summary={summary} lastPrices={lastPrices} />
    </section>
  </main>;
}
