import type { CommercialAnalytics } from "@/lib/commercial-reporting/analytics";
import { displayCents } from "@/components/admin/commercial-history-ui";
import styles from "./sales-dashboard.module.css";

const monthLabel = (month: string, short = false) => new Intl.DateTimeFormat("es-AR", { month: short ? "short" : "long", ...(short ? {} : { year: "numeric" }), timeZone: "UTC" }).format(new Date(month + "-01T12:00:00Z"));
const chartAmount = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", currencyDisplay: "narrowSymbol", notation: "compact", maximumFractionDigits: 0 });
const units = (quantity: number) => `${quantity} ${quantity === 1 ? "unidad" : "unidades"}`;

/** Six months of collected sales and what sold the most. The month's own total is already on top of the page. */
export function SalesDashboard({ analytics }: { analytics: CommercialAnalytics }) {
  const maximum = Math.max(1, ...analytics.trend.map(row => row.confirmedSalesCents));
  const [top, ...others] = analytics.products;
  const tie = top && others.some(product => product.quantity === top.quantity);
  return <>
    <div className={styles.dashboard}>
      <section aria-labelledby="sales-trend-title"><h3 id="sales-trend-title" className="font-semibold">Ventas cobradas por mes</h3>
        <ol className={styles.chart} aria-label="Ventas cobradas de los últimos seis meses">{analytics.trend.map(row => <li key={row.month} aria-label={`${monthLabel(row.month)}: ${displayCents(row.confirmedSalesCents)}`} title={displayCents(row.confirmedSalesCents)}><div className={styles.plot} aria-hidden="true"><span className={styles.bar} style={{ height: row.confirmedSalesCents ? `${Math.max(2, row.confirmedSalesCents / maximum * 100)}%` : "0" }} /></div><span className={styles.month} aria-hidden="true">{monthLabel(row.month, true)}</span><span className={styles.value} aria-hidden="true">{chartAmount.format(row.confirmedSalesCents / 100)}</span></li>)}</ol>
      </section>
      <section aria-labelledby="sales-product-title"><h3 id="sales-product-title" className="font-semibold">Lo más vendido en {monthLabel(analytics.report.month)}</h3>
        {top ? <ol className={styles.ranking}>{analytics.products.slice(0, 3).map(product => <li key={product.key}><span>{product.name}</span><strong>{units(product.quantity)}</strong></li>)}</ol> : <p className={styles.muted}>Todavía no hay ventas cobradas en este mes.</p>}
        {tie ? <p className={styles.muted}>Hay productos empatados en unidades vendidas.</p> : null}
      </section>
    </div>
    <p className={styles.muted}>Es del mes elegido arriba: no cambia al buscar ni filtrar, y las ventas de prueba no suman.{analytics.comparison.selectedMonthNotClosed ? " El mes está en curso." : ""}</p>
  </>;
}
