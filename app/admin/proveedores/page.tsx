import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { SupplierList, type SupplierStatusFilter } from "@/components/admin/suppliers/supplier-list";
import { requireAdminSession } from "@/lib/admin-session";
import { supplierContact } from "@/lib/suppliers/contact-links";
import { listSuppliers } from "@/services/suppliers";

type SuppliersPageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function SuppliersPage({ searchParams }: SuppliersPageProps) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const activeParam = firstParam(params.active);
  const status: SupplierStatusFilter = activeParam === "active" || activeParam === "inactive" ? activeParam : "all";
  // Few suppliers: all of them come once and the search filters while typing. The total also counts historical
  // imported purchases, which the supplier detail leaves out (as before this window).
  const suppliers = await listSuppliers();

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <SupplierList search={firstParam(params.q)} status={status} rows={suppliers.map(supplier => {
        const contact = supplierContact(supplier);
        return {
          id: supplier.id, name: supplier.name, normalizedName: supplier.normalized_name, contactName: supplier.contact_name, active: supplier.is_active,
          draftCount: supplier.draftCount, confirmedCount: supplier.confirmedPurchaseCount, lastPurchaseDate: supplier.lastPurchaseDate,
          totalPurchased: supplier.totalPurchased, quick: contact.quick, hasContact: Boolean(contact.number),
        };
      })} />
    </section>
  </main>;
}
