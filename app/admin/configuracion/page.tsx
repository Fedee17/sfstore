import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { brand } from "@/lib/brand";
import { requireAdminSession } from "@/lib/admin-session";

export default async function AdminConfigPage() {
  await requireAdminSession();

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-sf-brown">
          Admin
        </p>
        <h1 className="mt-3 text-4xl font-semibold">Datos de la tienda</h1>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <ConfigCard label="WhatsApp" value={brand.whatsapp} />
          <ConfigCard label="Instagram" value={brand.instagram} />
          <ConfigCard label="Dirección" value={brand.address} />
          <ConfigCard label="Horario" value={brand.hours} />
        </div>

        <div className="mt-8 rounded-3xl border border-sf-olive/20 bg-sf-olive/10 p-5 text-sm leading-6 text-sf-heading/70">
          Datos de contacto que utiliza la tienda. Esta pantalla es de consulta.
        </div>

        <Link href="/admin/configuracion/banners" className="mt-8 flex flex-col gap-1 rounded-3xl border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm hover:border-sf-olive/40">
          <span className="text-xl font-semibold">Banners de portada →</span>
          <span className="text-sm text-sf-heading/70">Cambiá las imágenes y textos que rotan arriba de todo en la página de inicio, con fechas de inicio y fin.</span>
        </Link>

        <Link href="/admin/configuracion/destacados" className="mt-4 flex flex-col gap-1 rounded-3xl border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm hover:border-sf-olive/40">
          <span className="text-xl font-semibold">Destacados de portada →</span>
          <span className="text-sm text-sf-heading/70">Elegí en qué orden aparecen los productos de «Los más elegidos» en la página de inicio.</span>
        </Link>
      </section>
    </main>
  );
}

function ConfigCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-sf-brown/15 bg-sf-surface/70 p-5 shadow-sm">
      <p className="text-sm font-semibold text-sf-brown">{label}</p>
      <p className="mt-3 text-xl font-semibold">{value}</p>
    </div>
  );
}
