export function AccessDenied() {
  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <section className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-5 py-12 text-center sm:px-8">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-sf-olive">
          Admin
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Acceso denegado</h1>
        <p className="mt-2 text-sm text-sf-muted">
          Este panel temporal requiere un token de desarrollo valido en la URL.
          Mas adelante se reemplazara por Supabase Auth.
        </p>
      </section>
    </main>
  );
}
