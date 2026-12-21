import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { rowItem } from "@/components/admin/orders/list-parts";
import { CopyValue } from "@/components/admin/storefront/copy-value";
import { brand } from "@/lib/brand";
import { requireAdminSession } from "@/lib/admin-session";

/** «Datos de la tienda» (owner approval 21/12/2026): what customers see, to read and copy. Values live in lib/brand.ts. */
const details: [label: string, value: string][] = [["WhatsApp", brand.whatsapp], ["Instagram", brand.instagram], ["Dirección", brand.address], ["Horario", brand.hours]];

export default async function AdminConfigPage() {
  await requireAdminSession();

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <h1 className={adminUi.title}>Tienda online</h1>
    <h2 className={adminUi.subtitle + " mt-6"}>Lo que ven tus clientes</h2>
    <ul className={adminUi.list + " mt-3"}>{details.map(([label, value]) => <li key={label} className={rowItem + " flex min-h-16 items-center gap-3 pl-3.5 sm:pl-4"}>
      <p className="min-w-0 flex-1 py-3">
        <span className="block text-[.9375rem] text-sf-muted">{label}</span>
        <span className="block text-[1.0625rem] font-semibold wrap-anywhere">{value}</span>
      </p>
      <CopyValue label={label} value={value} />
    </li>)}</ul>
    <p className="mt-4 text-sf-muted">Sólo consulta: desde acá no se cambian.</p>
  </section></main>;
}
