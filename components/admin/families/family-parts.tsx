import Link from "next/link";
import { adminUi } from "@/components/admin/admin-ui";

/** The first letter of a name, for the row's square. */
export function initial(name: string) {
  return name.trim().charAt(0).toLocaleUpperCase("es-AR") || "?";
}

/** «25 de 80 familias» with «Anterior» and «Siguiente» only when there is another page. */
export function PageNav({ label, page, pageSize, total, summary }: { label: string; page: number; pageSize: number; total: number; summary: string }) {
  if (!total) return null;
  return <nav aria-label={label} className="mt-3 flex flex-wrap items-center gap-3 text-sm text-sf-muted">
    {page > 1 ? <Link className={adminUi.secondary} href={`?page=${page - 1}`}>Anterior</Link> : null}
    <span>{total > pageSize ? `Página ${page} · ${summary}` : summary}</span>
    {page * pageSize < total ? <Link className={adminUi.secondary} href={`?page=${page + 1}`}>Siguiente</Link> : null}
  </nav>;
}
