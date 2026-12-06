import Link from "next/link";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { brand } from "@/lib/brand";
import { requireAdminSession } from "@/lib/admin-session";

const panel = "rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5";

export default async function AdminConfigPage() {
  await requireAdminSession();

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Datos de la tienda</h1>
        <p className="mt-1 text-sm text-sf-muted">Contacto que muestra la tienda. Solo consulta.</p>

        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <ConfigCard label="WhatsApp" value={brand.whatsapp} />
          <ConfigCard label="Instagram" value={brand.instagram} />
          <ConfigCard label="Dirección" value={brand.address} />
          <ConfigCard label="Horario" value={brand.hours} />
        </div>

        <h2 className="mt-8 text-xl font-semibold">Portada</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <SettingsLink href="/admin/configuracion/banners" title="Banners de portada" detail="Imágenes y textos que rotan arriba de la portada." />
          <SettingsLink href="/admin/configuracion/destacados" title="Destacados de portada" detail="Orden de «Los más elegidos» en la portada." />
        </div>
      </section>
    </main>
  );
}

function ConfigCard({ label, value }: { label: string; value: string }) {
  return (
    <div className={panel}>
      <p className="text-sm text-sf-muted">{label}</p>
      <p className="mt-1 break-words text-lg font-semibold">{value}</p>
    </div>
  );
}

function SettingsLink({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <Link href={href} className={`${panel} flex items-center gap-3 transition hover:border-sf-olive/40`}>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-sf-muted">{detail}</span>
      </span>
      <AdminIcon name="chevron" className="size-4 shrink-0 -rotate-90 text-sf-olive" />
    </Link>
  );
}
