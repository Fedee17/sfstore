"use client";

import Link from "next/link";

// Admin-wide fallback (owner review 27/11): a failed action (archive, featured, photos) used to show Next's default
// error page. Production hides the server message, so the text explains what to check instead of guessing the cause.
const secondary = "inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40";
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <main className="min-h-screen bg-sf-canvas px-5 py-10 text-sf-heading sm:px-8">
      <section role="alert" className="mx-auto grid max-w-2xl gap-4 rounded-2xl border border-sf-border/80 bg-sf-surface p-6">
        <h1 className="text-2xl font-semibold tracking-tight">No se pudo completar la acción</h1>
        <p className="text-sm leading-6 text-sf-muted">
          Puede ser la conexión o un dato que cambió. Antes de repetir, revisá si el cambio ya se aplicó.
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => retry()} className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">
            Volver a intentar
          </button>
          <Link href="/admin/productos" className={secondary}>
            Ir a Productos
          </Link>
          <Link href="/admin" className={secondary}>
            Ir al inicio
          </Link>
        </div>
        {digest ? <p className="text-xs text-sf-muted">Código para soporte: {digest}</p> : null}
      </section>
    </main>
  );
}
