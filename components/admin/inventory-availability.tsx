import Link from "next/link";
import { adminUi } from "@/components/admin/admin-ui";
import { StockMoreMenu, StockReplenish } from "@/components/admin/inventory/stock-replenish";
import { stockItems, type StockFilter } from "@/lib/admin/stock-replenish";
import { getAdminProductPublications } from "@/services/admin";
import { getStockHealth } from "@/services/commercial-history";

/** Reponer. Products and the sales reading are read once; the sales reading is advisory: if it fails, stock still shows
 * from lowest to highest and nothing is claimed to run out. */
export async function InventoryAvailability({ search, stock }: { search: string; stock: string }) {
  const [result, health] = await Promise.all([
    getAdminProductPublications({ requireComplete: true }),
    getStockHealth().catch(() => null),
  ]);
  const filter: StockFilter = stock === "out" || stock === "low" || stock === "risk" ? stock : "";
  return <>
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h1 className={adminUi.title + " mr-auto"}>Stock</h1>
      <Link href="/admin/compras/nueva" className={adminUi.primary}>Cargar una compra</Link>
      {result.error ? null : <StockMoreMenu />}
    </header>
    {result.error ? <p role="alert" className="mt-6 rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger">No pudimos leer los productos. Recargá para reintentar.</p>
      : <StockReplenish items={stockItems(result.data ?? [], health)} initialSearch={search} initialFilter={filter}
        notes={health && { to: health.to, from: health.from, idleFrom: health.idleFrom, unverifiedHistoricalSales: health.unverifiedHistoricalSales, unidentifiedLines: health.unidentifiedLines, uncertainExcluded: health.uncertainExcluded }} />}
  </>;
}
