import Link from "next/link";
import type { ReactNode } from "react";
import { WEEKDAYS } from "@/lib/admin/sales-heatmap";
import { getCustomerBehavior } from "@/services/customer-behavior";

type Behavior = Awaited<ReturnType<typeof getCustomerBehavior>>;

const panel = "mt-6 min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5";
const cell = "border-b border-sf-border/60 p-2";
const number = new Intl.NumberFormat("es-AR");
const decimal = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const count = (n: number, one: string, many: string) => `${number.format(n)} ${n === 1 ? one : many}`;
const pct = (value: number | null) => value === null ? "—" : `${decimal.format(value)} %`;
const short = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")} h`;
const readError = <p role="alert" className="mt-3 text-sm text-sf-danger">No pudimos leer los datos de la tienda. Recargá para reintentar.</p>;

async function load(): Promise<Behavior | null> {
  try { return await getCustomerBehavior(); } catch { return null; }
}

function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className={panel + " space-y-4"} aria-label={title}>
    <h3 className="text-xl font-semibold">{title}</h3>
    {note ? <p className="max-w-3xl text-sm text-sf-muted">{note}</p> : null}
    {children}
  </section>;
}

function Table({ caption, head, children }: { caption: string; head: string[]; children: ReactNode }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><caption className="sr-only">{caption}</caption>
    <thead><tr>{head.map((h, i) => <th key={h} scope="col" className={`border-b border-sf-border p-2 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
    <tbody>{children}</tbody></table></div>;
}

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-sf-muted">{children}</p>;

export function BehaviorFallback({ title }: { title: string }) {
  return <section className={panel} aria-busy="true"><h3 className="text-xl font-semibold">{title}</h3><p className="mt-3 text-sm text-sf-muted">Cargando…</p></section>;
}

function Change({ current, previous, percent = false }: { current: number | null; previous: number | null; percent?: boolean }) {
  if (current === null || previous === null || current === previous) return <span className="text-sf-muted">{current === previous && current !== null ? "Igual que la semana anterior" : "Sin semana anterior para comparar"}</span>;
  const diff = current - previous, up = diff > 0;
  const text = percent ? `${decimal.format(Math.abs(diff))} puntos` : previous ? `${decimal.format(Math.abs(diff / previous * 100))} %` : number.format(Math.abs(diff));
  return <span className={up ? "font-semibold text-sf-olive" : "font-semibold text-sf-warning"}>{`${up ? "+" : "−"}${text} contra la semana anterior`}</span>;
}

/** Block 1: the last 7 days against the 7 before, and visits against orders day by day. */
export async function BehaviorWeek() {
  const data = await load();
  if (!data) return <Panel title="Cómo va la semana">{readError}</Panel>;
  const { week } = data;
  const max = Math.max(1, ...week.days.map(d => d.visits));
  const width = 600, height = 160, step = width / week.days.length, bar = Math.max(2, step - 4);
  return <Panel title="Cómo va la semana" note="Últimos 7 días contra los 7 anteriores. Se cuentan pestañas del navegador, no personas; los pedidos suman la web y WhatsApp.">
    <div className="grid gap-3 sm:grid-cols-3">
      {([["Visitas", week.current.visits, week.previous.visits, false], ["Pedidos", week.current.orders, week.previous.orders, false],
        ["Visitas que terminan en pedido", week.current.conversion, week.previous.conversion, true]] as const).map(([label, current, previous, percent]) =>
        <div key={label} className="rounded-2xl bg-sf-canvas p-4">
          <p className="text-sm font-semibold text-sf-muted">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{percent ? pct(current) : number.format(current ?? 0)}</p>
          <p className="text-sm"><Change current={current} previous={previous} percent={percent} /></p>
        </div>)}
    </div>
    {week.measuredDays ? <figure className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height + 18}`} className="h-auto w-full" role="img" aria-label="Visitas y pedidos por día, últimos 30 días">
        {week.days.map((d, i) => {
          const h = d.visits / max * height, x = i * step + 2;
          return <g key={d.day}>
            <rect x={x} y={height - h} width={bar} height={h} rx="2" className="fill-sf-olive/30"><title>{`${short(d.day)}: ${count(d.visits, "visita", "visitas")} · ${count(d.orders, "pedido", "pedidos")}`}</title></rect>
            {d.orders ? <circle cx={x + bar / 2} cy={Math.max(6, height - h - 8)} r="5" className="fill-sf-olive" /> : null}
            {i % 5 === 0 || i === week.days.length - 1 ? <text x={x + bar / 2} y={height + 14} textAnchor="middle" className="fill-sf-muted text-[10px]">{short(d.day)}</text> : null}
          </g>;
        })}
      </svg>
      <figcaption className="text-xs text-sf-muted">Barras: visitas del día. Punto: hubo al menos un pedido. Pasá el mouse por un día para ver los números; sirve para ver si una publicación movió algo.</figcaption>
    </figure> : <Empty>Todavía no hay visitas medidas: se empiezan a contar desde que se activa la medición.</Empty>}
    {week.measuredDays ? <details><summary className="cursor-pointer text-sm font-semibold text-sf-olive">Ver como tabla</summary>
      <div className="mt-3"><Table caption="Visitas y pedidos por día" head={["Día", "Visitas", "Pedidos"]}>
        {[...week.days].reverse().filter(d => d.visits || d.orders).map(d => <tr key={d.day}><th scope="row" className={cell + " font-normal"}>{short(d.day)}</th>
          <td className={cell + " text-right tabular-nums"}>{number.format(d.visits)}</td><td className={cell + " text-right tabular-nums"}>{number.format(d.orders)}</td></tr>)}
      </Table></div></details> : null}
  </Panel>;
}

/** Block 2: visits, orders and conversion per source and per campaign tag. */
export async function BehaviorSources() {
  const data = await load();
  if (!data) return <Panel title="Qué trae clientes">{readError}</Panel>;
  return <Panel title="Qué trae clientes" note="Últimos 30 días, por pestaña. Para saber qué historia o publicación funcionó, sumá una etiqueta al enlace: ?utm_source=instagram&utm_campaign=historia-9pm.">
    {data.sources.length ? <Table caption="Visitas y pedidos por origen" head={["Origen", "Visitas", "Pedidos", "Visitas que terminan en pedido"]}>
      {data.sources.map(row => <tr key={row.source}><th scope="row" className={cell + " font-semibold"}>{row.label}</th>
        <td className={cell + " text-right tabular-nums"}>{number.format(row.visits)}</td><td className={cell + " text-right tabular-nums"}>{number.format(row.orders)}</td>
        <td className={cell + " text-right tabular-nums"}>{pct(row.visits ? row.orders / row.visits * 100 : null)}</td></tr>)}
    </Table> : <Empty>Todavía no hay visitas medidas.</Empty>}
    <div className="space-y-2"><h4 className="font-semibold">Campañas</h4>
      {data.campaigns.length ? <Table caption="Visitas y pedidos por campaña" head={["Campaña", "Visitas", "Pedidos", "Visitas que terminan en pedido"]}>
        {data.campaigns.map(row => <tr key={row.campaign}><th scope="row" className={cell + " font-semibold"}>{row.campaign}</th>
          <td className={cell + " text-right tabular-nums"}>{number.format(row.visits)}</td><td className={cell + " text-right tabular-nums"}>{number.format(row.orders)}</td>
          <td className={cell + " text-right tabular-nums"}>{pct(row.visits ? row.orders / row.visits * 100 : null)}</td></tr>)}
      </Table> : <Empty>Ningún enlace con utm_campaign en el período.</Empty>}
    </div>
  </Panel>;
}

/** Block 3: per product and category, who looked, who added to the cart and who bought; and stock nobody opened. */
export async function BehaviorProducts() {
  const data = await load();
  if (!data) return <Panel title="Qué miran y qué compran">{readError}</Panel>;
  const { items, categories, unseen } = data.products;
  return <Panel title="Qué miran y qué compran" note="Últimos 30 días: visitas a la página del producto, pestañas que lo agregaron al carrito y unidades vendidas en todos los canales.">
    {items.length ? <Table caption="Productos más mirados" head={["Producto", "Lo vieron", "Al carrito", "Vendidos", "Stock hoy"]}>
      {items.map(row => <tr key={row.id}><th scope="row" className={cell + " font-normal"}>
        <span className="font-semibold">{row.name}</span>
        {row.views >= 5 && !row.sold ? <span className="ml-2 rounded-full bg-sf-warning-soft px-2 py-0.5 text-xs font-semibold text-sf-warning">Interesa y no se vende</span> : null}</th>
        <td className={cell + " text-right tabular-nums"}>{number.format(row.views)}</td><td className={cell + " text-right tabular-nums"}>{number.format(row.carts)}</td>
        <td className={cell + " text-right tabular-nums"}>{number.format(row.sold)}</td><td className={`${cell} text-right tabular-nums ${row.stock ? "" : "font-semibold text-sf-warning"}`}>{row.stock ? number.format(row.stock) : "Sin stock"}</td></tr>)}
    </Table> : <Empty>Todavía no hay visitas medidas.</Empty>}
    {items.some(row => row.views >= 5 && !row.sold) ? <p className="text-sm text-sf-muted">«Interesa y no se vende»: 5 visitas o más sin ventas. Revisá precio, fotos o descripción.</p> : null}
    <div className="space-y-2"><h4 className="font-semibold">Por categoría</h4>
      {categories.length ? <Table caption="Visitas, carrito y ventas por categoría" head={["Categoría", "Lo vieron", "Al carrito", "Vendidos"]}>
        {categories.map(row => <tr key={row.name}><th scope="row" className={cell + " font-semibold"}>{row.name}</th>
          <td className={cell + " text-right tabular-nums"}>{number.format(row.views)}</td><td className={cell + " text-right tabular-nums"}>{number.format(row.carts)}</td>
          <td className={cell + " text-right tabular-nums"}>{number.format(row.sold)}</td></tr>)}
      </Table> : <Empty>Sin datos en el período.</Empty>}
    </div>
    <div className="space-y-2"><h4 className="font-semibold">Con stock y sin visitas</h4>
      <p className="text-sm text-sf-muted">{unseen.count ? `${count(unseen.count, "producto publicado con stock no tuvo", "productos publicados con stock no tuvieron")} ninguna visita. Candidatos para la portada o una publicación en Instagram.` : "Todos los productos publicados con stock tuvieron visitas."}</p>
      {unseen.items.length ? <details><summary className="cursor-pointer text-sm font-semibold text-sf-olive">{unseen.count > unseen.items.length ? `Ver los ${unseen.items.length} con más stock` : `Ver los ${unseen.items.length}`}</summary>
        <ol className="mt-2 grid gap-1 text-sm">{unseen.items.map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-sf-canvas px-3 py-2">
          <span className="min-w-0 break-words font-semibold">{row.name}</span><span className="text-sf-muted">{`stock ${number.format(row.stock)}`}</span></li>)}</ol></details> : null}
    </div>
  </Panel>;
}

/** Block 4: store visits by weekday and hour, to choose when to post and when to answer fast. */
export async function BehaviorHours() {
  const data = await load();
  if (!data) return <Panel title="Cuándo entran">{readError}</Panel>;
  const { cells, total, peak } = data.hours;
  const active = cells.flatMap(row => row.flatMap((visits, hour) => visits ? [hour] : []));
  const hours = active.length ? Array.from({ length: Math.max(...active) - Math.min(...active) + 1 }, (_, i) => Math.min(...active) + i) : [];
  const max = Math.max(1, ...cells.flat());
  return <Panel title="Cuándo entran" note={`Visitas a la tienda de los últimos 30 días por día y hora.${peak ? ` El momento con más visitas es el ${WEEKDAYS[peak.weekday].toLowerCase()} de ${hourLabel(peak.hour)} a ${hourLabel(peak.hour + 1)}.` : ""} Publicá un rato antes de ese horario y tené el WhatsApp a mano.`}>
    {total ? <div className="overflow-x-auto"><table className="border-separate border-spacing-1 text-center text-xs"><caption className="sr-only">Visitas por día de la semana y hora, últimos 30 días</caption>
      <thead><tr><th scope="col" className="p-1 text-left">Día</th>{hours.map(hour => <th key={hour} scope="col" className="p-1 font-normal text-sf-muted">{String(hour).padStart(2, "0")}</th>)}</tr></thead>
      <tbody>{cells.map((row, weekday) => <tr key={weekday}><th scope="row" className="p-1 pr-2 text-left font-semibold">{WEEKDAYS[weekday]}</th>{hours.map(hour => {
        const visits = row[hour], ratio = visits / max;
        return <td key={hour} title={`${WEEKDAYS[weekday]} ${hourLabel(hour)}: ${count(visits, "visita", "visitas")}`} className={`size-8 min-w-8 rounded-md tabular-nums ${ratio > 0.5 ? "text-sf-surface" : "text-sf-heading"}`}
          style={{ backgroundColor: visits ? `rgba(68,79,37,${(0.15 + 0.85 * ratio).toFixed(2)})` : "var(--color-sf-canvas)" }}>{visits || ""}</td>;
      })}</tr>)}</tbody></table></div> : <Empty>Todavía no hay visitas medidas por horario.</Empty>}
    <p className="text-sm text-sf-muted">Para compararlo con las ventas, mirá <Link className="font-semibold text-sf-olive underline-offset-4 hover:underline" href="/admin/analytics#ultimos-dias">Días y horarios de venta</Link>.</p>
  </Panel>;
}

const STEP_LABELS = { visita: "Entraron", product: "Vieron un producto", cart: "Agregaron al carrito", checkout: "Empezaron la compra", pedido: "Hicieron el pedido" } as const;

/** Block 5 (part): the funnel by device, and the out-of-stock inquiries. */
export async function BehaviorFriction() {
  const data = await load();
  if (!data) return <Panel title="Celular y computadora">{readError}</Panel>;
  const measured = data.devices.some(device => device.steps.visita);
  return <>
    <Panel title="Celular y computadora" note="Cuántas pestañas llegan a cada paso desde el celular y desde la computadora. Si el celular se cae mucho más en un paso, ahí hay algo para arreglar en la página.">
      {measured ? <Table caption="Pasos de compra por tipo de dispositivo" head={["Paso", ...data.devices.map(device => device.label)]}>
        {(Object.keys(STEP_LABELS) as (keyof typeof STEP_LABELS)[]).map(step => <tr key={step}><th scope="row" className={cell + " font-normal"}>{STEP_LABELS[step]}</th>
          {data.devices.map(device => <td key={device.device} className={cell + " text-right tabular-nums"}>{number.format(device.steps[step])}</td>)}</tr>)}
        <tr><th scope="row" className={cell + " font-semibold"}>Visitas que terminan en pedido</th>
          {data.devices.map(device => <td key={device.device} className={cell + " text-right font-semibold tabular-nums"}>{pct(device.conversion)}</td>)}</tr>
      </Table> : <Empty>Todavía no hay visitas medidas por dispositivo.</Empty>}
    </Panel>
    <Panel title="Consultas sin stock" note="Últimos 30 días: veces que tocaron «Sin stock: consultar» o «Consultar disponibilidad». Sirve para decidir qué reponer primero.">
      {data.inquiries.length ? <ol className="grid gap-1 text-sm">{data.inquiries.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sf-canvas px-3 py-2">
        <span className="min-w-0 break-words font-semibold">{item.name}</span>
        <span className="text-sf-muted">{count(item.inquiries, "consulta", "consultas")} · {item.stock > 0 ? `stock ${number.format(item.stock)}` : "sin stock"}</span>
      </li>)}</ol> : <Empty>Ninguna en el período.</Empty>}
    </Panel>
  </>;
}
