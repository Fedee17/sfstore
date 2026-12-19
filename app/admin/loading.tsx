const bar="animate-pulse rounded-xl bg-sf-border/50";
const menuBar="h-[42px] animate-pulse rounded-xl bg-sf-surface/10";

/** Same frame as AdminNav, so the menu and the phone bar do not jump while a page loads. */
export default function AdminLoading() {
  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <aside data-admin-sidebar aria-hidden="true" className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex">
        <div className="flex h-full w-[15.5rem] flex-col gap-2 bg-linear-to-b from-sf-menu to-sf-menu-deep px-3.5 py-5">
          <div className={menuBar + " mb-3"} />
          {[0, 1, 2, 3, 4, 5, 6, 7].map(row => <div key={row} className={menuBar} />)}
        </div>
      </aside>
      <header aria-hidden="true" className="sticky top-0 z-30 border-b border-sf-border/70 bg-sf-canvas/90 lg:hidden">
        <div className="flex items-center gap-2.5 px-4 py-2.5 sm:px-8">
          <div className={bar + " size-11"} />
          <div className={bar + " h-11 flex-1"} />
          <div className="h-11 w-32 animate-pulse rounded-xl bg-sf-olive/30" />
        </div>
      </header>
      <section role="status" aria-live="polite" className="mx-auto max-w-[1000px] px-4 py-8 sm:px-8">
        <p className="text-sm font-semibold text-sf-muted">Cargando panel...</p>
        <div className={bar + " mt-3 h-9 max-w-xs"} />
        <div className={bar + " mt-6 h-40"} />
        <div className={bar + " mt-8 h-56"} />
      </section>
    </main>
  );
}
