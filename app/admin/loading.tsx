const bar="animate-pulse rounded-xl bg-sf-border/50";

/** Same frame as AdminNav, so the side menu and top bar do not jump while a page loads. */
export default function AdminLoading() {
  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <aside data-admin-sidebar aria-hidden="true" className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex">
        <div className="flex h-full w-60 flex-col gap-3 border-r border-sf-border bg-sf-surface px-3 py-5">
          <div className={bar + " mx-2 mb-3 h-8 w-32"} />
          {[0, 1, 2, 3, 4, 5].map(row => <div key={row} className={bar + " h-9"} />)}
        </div>
      </aside>
      <header aria-hidden="true" className="sticky top-0 z-30 border-b border-sf-border/70 bg-sf-canvas/90">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-8">
          <div className={bar + " size-11 lg:hidden"} />
          <div className={bar + " h-11 flex-1"} />
          <div className="h-11 w-32 animate-pulse rounded-xl bg-sf-olive/30" />
        </div>
      </header>
      <section role="status" aria-live="polite" className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <p className="text-sm font-semibold text-sf-muted">Cargando panel...</p>
        <div className={bar + " mt-3 h-9 max-w-xs"} />
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map(card => <div key={card} className="h-32 animate-pulse rounded-2xl border border-sf-border/80 bg-sf-surface" />)}
        </div>
        <div className="mt-8 h-40 animate-pulse rounded-2xl border border-sf-border/80 bg-sf-surface" />
      </section>
    </main>
  );
}
