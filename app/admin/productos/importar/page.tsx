import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { ProductImportTool } from "@/components/admin/products/product-import-tool";
import { requireAdminSession } from "@/lib/admin-session";
import Link from "next/link";

type ImportPageSearchParams = Record<string, string | string[] | undefined>;

type ImportPageProps = {
  searchParams?: Promise<ImportPageSearchParams>;
};

function getParam(params: ImportPageSearchParams, key: string) {
  const value = params[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function AdminProductImportPage({
  searchParams,
}: ImportPageProps) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const created = getParam(params, "created");
  const updated = getParam(params, "updated");
  const errors = getParam(params, "errors");
  const blocked = getParam(params, "blocked");
  const duplicates = getParam(params, "duplicates");
  const resultMessage =
    created || updated || errors || blocked || duplicates
      ? `Importación completada: ${created || "0"} producto(s) creado(s), ${updated || "0"} actualizado(s), ${errors || "0"} omitido(s) por error y ${blocked || "0"} bloqueado(s) y ${duplicates || "0"} duplicado(s).`
      : null;
  const automaticSyncConfigured = Boolean(
    process.env.GOOGLE_SHEETS_SYNC_SECRET &&
      process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://"),
  );

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Link href="/admin/productos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a productos</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Importar productos</h1>
        <p className="mt-1 text-sm text-sf-muted">Subí el Excel, elegí la hoja y revisá la vista previa antes de guardar.</p>

        <div className="mt-6 grid gap-5 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
          <aside className="rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5">
            <h2 className="text-lg font-semibold">Hojas soportadas</h2>
            <div className="mt-3 grid gap-2 text-sm text-sf-muted">
              <p className="break-words rounded-xl bg-sf-canvas p-3">
                <strong className="text-sf-heading">Producto Perfumes:</strong> producto, costo, precio lista, precio especial y proveedor.
              </p>
              <p className="break-words rounded-xl bg-sf-canvas p-3">
                <strong className="text-sf-heading">Termos y Mates:</strong> detecta mates, termos, bombillas y accesorios por nombre.
              </p>
              <p className="break-words rounded-xl bg-sf-canvas p-3">
                <strong className="text-sf-heading">Precios Productos:</strong> toma precio lista, precio efectivo/transferencia y costo.
              </p>
            </div>
            <p className="mt-3 break-words text-xs text-sf-muted">
              Proveedores, compras y ventas no se importan. Nada que falte en el archivo se borra ni se archiva.
            </p>
          </aside>

          <ProductImportTool
            resultMessage={resultMessage}
            automaticSyncConfigured={automaticSyncConfigured}
          />
        </div>
      </section>
    </main>
  );
}
