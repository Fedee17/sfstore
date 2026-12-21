import { getProductHistory } from "@/services/product-history";
import { SheetRow } from "@/components/admin/product-sheet/sheet-row";
import { historySummary } from "@/components/admin/product-sheet/sheet-text";

// Last row of the product sheet. Closed it already tells the last change; a read error shows without opening it.
const row = "grid min-h-[60px] grid-cols-1 items-center gap-x-4 border-b border-sf-border py-3 sm:grid-cols-[180px_minmax(0,1fr)]";

export function ProductHistoryFallback() {
  return <div className={row} aria-busy="true"><h2 className="font-semibold">Historial</h2><p className="text-sf-muted">Cargando historial…</p></div>;
}

/** Price, status and visibility changes of one product, newest first. */
export async function ProductHistory({ productId }: { productId: string }) {
  let history: Awaited<ReturnType<typeof getProductHistory>>;
  try {
    history = await getProductHistory(productId);
  } catch {
    return <div className={row}><h2 className="font-semibold">Historial</h2><p role="alert" className="font-semibold text-sf-danger">No pudimos leer el historial de este producto.</p></div>;
  }
  if (!history.entries.length) {
    return <div className={row}><h2 className="font-semibold">Historial</h2><p className="text-sf-muted">Todavía no hay cambios registrados.</p></div>;
  }
  return (
    <section aria-label="Historial">
      <SheetRow label="Historial" summary={historySummary(history.entries[0])}>
        <ol className="grid gap-3 text-sm">
          {history.entries.map(entry => <li key={entry.key} className="grid gap-1 border-b border-sf-border pb-3 last:border-0">
            <p className="font-semibold">{entry.when} <span className="font-normal text-sf-muted">· {entry.source}</span></p>
            <ul className="grid gap-1">{entry.changes.map(change => <li key={change.field} className="break-words">{change.label}: de {change.from} a <strong>{change.to}</strong></li>)}</ul>
          </li>)}
        </ol>
        {history.truncated ? <p className="text-sm text-sf-muted">Son los últimos cambios registrados.</p> : null}
      </SheetRow>
    </section>
  );
}
