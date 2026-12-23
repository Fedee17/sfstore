import Link from "next/link";
import type { ReactNode } from "react";
import { WEEKDAYS } from "@/lib/admin/sales-heatmap";
import { BEHAVIOR_MIN_DAYS, CAMPAIGN_MIN_VISITS, MAP_MIN_VIEWS, type ProductZone } from "@/lib/catalog/customer-behavior";
import type { DeviceStep } from "@/lib/catalog/store-signals";
import { getCustomerBehavior } from "@/services/customer-behavior";
import { getPurchaseFunnel } from "@/services/purchase-funnel";

type Behavior = Awaited<ReturnType<typeof getCustomerBehavior>>;

const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5";
const link = "text-sm font-semibold text-sf-olive underline-offset-4 hover:underline";
const cell = "border-b border-sf-border/60 p-2";
const number = new Intl.NumberFormat("es-AR");
const decimal = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const count = (n: number, one: string, many: string) => `${number.format(n)} ${n === 1 ? one : many}`;
const pct = (value: number | null) => value === null ? "—" : `${decimal.format(value)} %`;
const per100 = (value: number) => value >= 10 ? number.format(Math.round(value)) : decimal.format(value);
const short = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const hourLabel = (hour: number) => `${hour} h`;
const weekday = (index: number) => WEEKDAYS[index].toLowerCase();
/** Singular and plural for a tab that placed a web order or opened WhatsApp from the checkout. */
const ORDERED = ["pidió o pasó a WhatsApp", "pidieron o pasaron a WhatsApp"] as const;
const readError = <p role="alert" className="text-sm text-sf-danger">No pudimos leer los datos de la tienda. Recargá para reintentar.</p>;

async function load(): Promise<Behavior | null> {
  try { return await getCustomerBehavior(); } catch { return null; }
}

/** A titled block of the page: heading on the left, the period or a link on the right. */
function Block({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return <section id={id} className="mt-12 scroll-mt-6" aria-labelledby={`${id}-title`}>
    <header className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
      <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight">{title}</h2>
      {aside ? <span className="text-sm text-sf-muted">{aside}</span> : null}
    </header>
    {children}
  </section>;
}

function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return <section className={`${panel} space-y-3`} aria-label={title}>
    {title ? <h3 className="text-lg font-semibold">{title}</h3> : null}
    {children}
  </section>;
}

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-sf-muted">{children}</p>;

export function BehaviorFallback({ title }: { title: string }) {
  return <section className={`${panel} mt-6`} aria-busy="true"><h3 className="text-lg font-semibold">{title}</h3><p className="mt-3 text-sm text-sf-muted">Cargando…</p></section>;
}

/** «+3» or «−2» next to a figure of the week, against the week before when it was measured. */
function Delta({ current, previous }: { current: number; previous: number | null }) {
  if (previous === null || current === previous) return null;
  const diff = current - previous;
  return <i className="ml-2 text-xs not-italic text-sf-highlight">{`${diff > 0 ? "+" : "−"}${decimal.format(Math.abs(diff))}`}</i>;
}

/** Visits per measured day (up to 30); dots on the days with sales, the last 7 days shaded. */
function Pulse({ days }: { days: Behavior["week"]["days"] }) {
  const width = 900, height = 70, max = Math.max(1, ...days.map(d => d.visits)), step = width / Math.max(1, days.length - 1);
  const points = days.map((d, i) => [i * step, height - d.visits / max * (height - 10)] as const);
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const weekStart = days.length > 7 ? (days.length - 7) * step : null;
  return <svg viewBox={`0 0 ${width} ${height + 18}`} className="h-auto w-full" role="img" aria-label={`Visitas por día desde el ${short(days[0].day)}; los puntos marcan los días con ventas`}>
    {weekStart === null ? null : <rect x={weekStart} y="0" width={width - weekStart} height={height} className="fill-sf-on-deep/5" />}
    <path d={`${line} L${width},${height} L0,${height} Z`} className="fill-sf-highlight/10" />
    <path d={line} fill="none" strokeWidth="2" className="stroke-sf-highlight" />
    {days.map((d, i) => d.sales ? <circle key={d.day} cx={points[i][0]} cy={points[i][1]} r="4" className="fill-sf-highlight">
      <title>{`${short(d.day)}: ${count(d.visits, "visita", "visitas")} · ${count(d.sales, "venta", "ventas")}`}</title></circle> : null)}
    <text x="0" y={height + 14} className="fill-sf-on-deep-muted text-[10px]">{`desde el ${short(days[0].day)}`}</text>
    {weekStart === null ? null : <text x={weekStart + 4} y={height + 14} className="fill-sf-on-deep-muted text-[10px]">últimos 7 días</text>}
    <text x={width} y={height + 14} textAnchor="end" className="fill-sf-on-deep-muted text-[10px]">puntos: días con ventas</text>
  </svg>;
}

const ACTION_TAGS = {
  restock: ["Reponer", "bg-sf-warning-soft text-sf-warning"],
  post: ["Instagram", "bg-sf-olive-soft text-sf-olive-strong"],
  review: ["Revisar la ficha", "border border-sf-border bg-sf-canvas text-sf-heading"],
} as const;

function Action({ action }: { action: Behavior["actions"][number] }) {
  const [tag, tone] = ACTION_TAGS[action.kind];
  const body = action.kind === "restock"
    ? { title: action.name, why: `${action.views ? `${count(action.views, "visita", "visitas")} y ` : ""}${count(action.inquiries, "consulta", "consultas")} en el mes, y hoy no hay stock.`, href: "/admin/compras/nueva", go: "Cargar una compra" }
    : action.kind === "post"
      ? { title: `Publicá el ${weekday(action.weekday)} antes de las ${hourLabel(action.hour)}`, why: `Es el horario con más visitas.${action.campaign ? ` La campaña que mejor anduvo es «${action.campaign.campaign}»: cada 100 visitas, ${decimal.format(action.campaign.orders / action.campaign.visits * 100)} pidieron o pasaron a WhatsApp.` : ""}`, href: "#cuando-entran", go: "Ver horarios" }
      : { title: action.name, why: `${count(action.views, "visita", "visitas")} en el mes y ninguna venta. Probá otra foto, el precio o una descripción más clara.`, href: "href" in action ? action.href : "/admin/productos", go: "Editar producto" };
  return <article className={`${panel} flex flex-col gap-2`}>
    <span className={`self-start rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{tag}</span>
    <h3 className="text-lg font-semibold leading-snug">{body.title}</h3>
    <p className="text-sm text-sf-muted">{body.why}</p>
    <Link className={`${link} mt-auto`} href={body.href}>{body.go}</Link>
  </article>;
}

/** Block 1: the week in a sentence, the 30-day pulse, and up to three things to do, by fixed rules. */
export async function BehaviorWeek() {
  const data = await load();
  if (!data) return <Panel title="Cómo va la semana">{readError}</Panel>;
  const { week, actions } = data;
  const { current, previous, bestDay } = week;
  const change = !previous?.visits ? "" : current.visits === previous.visits ? ", igual que la semana pasada"
    : `, ${number.format(Math.round(Math.abs((current.visits - previous.visits) / previous.visits * 100)))} % ${current.visits > previous.visits ? "más" : "menos"} que la semana pasada`;
  // Until a whole week was measured, the figures cover the days since the measurement started.
  const span = bestDay || previous ? "en los últimos 7 días" : week.start ? `desde el ${short(week.start)}, cuando empezó la medición` : "";
  const stats: [string, ReactNode][] = [
    ["Ventas", <>{number.format(current.sales)}<Delta current={current.sales} previous={previous?.sales ?? null} /></>],
    ["De esas, por la web", number.format(current.web)],
    bestDay ? ["Mejor día", WEEKDAYS[bestDay.weekday]] : ["Días medidos", number.format(week.measuredDays)],
  ];
  return <>
    <section className="mt-3 grid gap-8 rounded-2xl bg-sf-deep p-6 text-sf-on-deep sm:p-9 lg:grid-cols-[1.6fr_1fr] lg:items-end" aria-label="Cómo va la semana">
      {week.measuredDays
        ? <p className="max-w-[24ch] text-2xl font-medium leading-snug tracking-tight sm:text-3xl">
          Entraron <span className="font-semibold text-sf-highlight">{number.format(current.visits)}</span> visitas {span}{change}.
          {bestDay ? ` El ${weekday(bestDay.weekday)} fue el mejor día.` : ""}
        </p>
        : <p className="text-xl font-medium">Todavía no hay visitas medidas: se cuentan desde que se activó la medición.</p>}
      <dl className="grid gap-3 text-sm">{stats.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-3 border-b border-sf-on-deep/15 pb-2">
        <dt className="text-sf-on-deep-muted">{label}</dt><dd className="text-xl font-semibold tabular-nums">{value}</dd>
      </div>)}</dl>
      {week.measuredDays ? <div className="lg:col-span-2">
        <Pulse days={week.days} />
        <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-sf-highlight">Ver como tabla</summary>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[320px] text-left text-sm"><caption className="sr-only">Visitas y ventas por día</caption>
            <thead><tr>{["Día", "Visitas", "Ventas", "Por la web"].map((h, i) => <th key={h} scope="col" className={`border-b border-sf-on-deep/20 p-2 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>{[...week.days].reverse().filter(d => d.visits || d.sales).map(d => <tr key={d.day}>
              <th scope="row" className="border-b border-sf-on-deep/10 p-2 font-normal">{short(d.day)}</th>
              <td className="border-b border-sf-on-deep/10 p-2 text-right tabular-nums">{number.format(d.visits)}</td>
              <td className="border-b border-sf-on-deep/10 p-2 text-right tabular-nums">{number.format(d.sales)}</td>
              <td className="border-b border-sf-on-deep/10 p-2 text-right tabular-nums">{number.format(d.web)}</td></tr>)}</tbody></table></div>
        </details>
      </div> : null}
    </section>
    {actions.length ? <section className="mt-8" aria-labelledby="acciones-title">
      <h2 id="acciones-title" className="mb-4 text-2xl font-semibold tracking-tight">Qué hacer esta semana</h2>
      <div className="grid gap-4 md:grid-cols-3">{actions.map(action => <Action key={action.kind} action={action} />)}</div>
    </section> : null}
  </>;
}

const SHADES = ["bg-sf-olive", "bg-sf-olive/80", "bg-sf-olive/60", "bg-sf-olive/45", "bg-sf-olive/30", "bg-sf-olive/20", "bg-sf-olive/10"];

/** Block 2: where visits come from, how well each source sells, and the campaigns by tag. */
export async function BehaviorSources() {
  const data = await load();
  if (!data) return <Block id="fuentes" title="Qué trae clientes"><Panel>{readError}</Panel></Block>;
  const { sources, campaigns, highlights } = data;
  const total = sources.reduce((n, row) => n + row.visits, 0);
  const best = Math.max(0, ...sources.map(row => row.visits ? row.orders / row.visits : 0));
  // `orders` counts web orders and checkouts that opened WhatsApp (the message may never be sent), so no text calls them
  // orders or sales. With none in the period, every source would read «0 %».
  const anyOrder = sources.some(row => row.orders > 0);
  return <Block id="fuentes" title="Qué trae clientes" aside="Últimos 30 días">
    <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
      <Panel title="De dónde vienen">
        {total ? <>
          <div className="flex h-11 overflow-hidden rounded-xl" role="img" aria-label={sources.map(row => `${row.label}: ${Math.round(row.visits / total * 100)} % de las visitas`).join(", ")}>
            {sources.map((row, i) => row.visits ? <div key={row.source} title={`${row.label}: ${count(row.visits, "visita", "visitas")}`} style={{ flexGrow: row.visits }}
              className={`flex items-center overflow-hidden whitespace-nowrap px-2.5 text-xs font-semibold ${SHADES[i] ?? SHADES[SHADES.length - 1]} ${i < 3 ? "text-sf-on-deep" : "text-sf-heading"}`}>
              {row.visits / total > 0.08 ? `${row.label} ${Math.round(row.visits / total * 100)} %` : ""}</div> : null)}
          </div>
          {anyOrder ? <>
          <p className="text-xs text-sf-muted">Qué parte de las visitas de cada origen pidió o pasó a WhatsApp desde el checkout</p>
          <ul className="grid gap-2 text-sm">{sources.map((row, i) => <li key={row.source} className="grid grid-cols-[minmax(0,9rem)_1fr_4.5rem] items-center gap-3">
            <span className="flex min-w-0 items-center gap-2"><span aria-hidden="true" className={`size-2.5 shrink-0 rounded-sm ${SHADES[i] ?? SHADES[SHADES.length - 1]}`} /><span className="truncate">{row.label}</span></span>
            <span aria-hidden="true" className="h-2 rounded-full bg-sf-canvas"><span className="block h-2 rounded-full bg-sf-olive" style={{ width: `${best ? (row.visits ? row.orders / row.visits : 0) / best * 100 : 0}%` }} /></span>
            <span className="text-right tabular-nums" title={`${count(row.visits, "visita", "visitas")} · ${count(row.orders, ...ORDERED)}`}>{pct(row.visits ? row.orders / row.visits * 100 : null)}</span>
          </li>)}</ul>
          </> : <>
            <ul className="grid gap-1.5 text-sm">{sources.map((row, i) => <li key={row.source} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2"><span aria-hidden="true" className={`size-2.5 shrink-0 rounded-sm ${SHADES[i] ?? SHADES[SHADES.length - 1]}`} /><span className="truncate">{row.label}</span></span>
              <span className="tabular-nums text-sf-muted">{count(row.visits, "visita", "visitas")}</span></li>)}</ul>
            <Empty>Todavía nadie pidió ni pasó a WhatsApp desde el checkout, así que no se sabe qué origen trae más compradores. Las ventas que cerrás por WhatsApp o en el local no quedan ligadas a un origen.</Empty>
          </>}
        </> : <Empty>Todavía no hay visitas medidas.</Empty>}
      </Panel>
      <Panel title="Campañas">
        <p className="text-xs text-sf-muted">De cada 100 visitas de una historia o publicación con link marcado, cuántas pidieron o pasaron a WhatsApp</p>
        {campaigns.length ? <ul className="grid gap-2.5">{campaigns.map(row => {
          const tag = row.campaign === highlights.best ? "la que mejor convierte" : row.campaign === highlights.widest ? "la que más trae"
            : row.visits >= CAMPAIGN_MIN_VISITS && !row.orders ? "trae curiosos" : "";
          return <li key={row.campaign} className={`grid grid-cols-[1fr_auto] gap-x-3 rounded-xl px-3.5 py-3 ${row.campaign === highlights.best ? "bg-sf-olive-soft" : "bg-sf-canvas"}`}>
            <span className="min-w-0 break-words font-semibold">{row.campaign}</span>
            <span className="text-right text-xl font-semibold tabular-nums">{row.visits ? decimal.format(row.orders / row.visits * 100) : "—"}</span>
            <span className="text-xs text-sf-muted">{`${count(row.visits, "visita", "visitas")} · ${count(row.orders, ...ORDERED)}`}</span>
            <span className="text-right text-xs text-sf-muted">{tag}</span>
          </li>;
        })}</ul> : <Empty>Para ver cuánto trae una historia o publicación, compartí el link de la tienda con un nombre al final, por ejemplo <b className="break-all">sfstore-ten.vercel.app/?utm_campaign=historia-9pm</b>. Aparece acá como «historia-9pm».</Empty>}
      </Panel>
    </div>
  </Block>;
}

const ZONES: Record<ProductZone, [string, string]> = {
  star: ["Estrellas", "Muchas visitas y se venden. Que no falten."],
  stuck: ["Interesa y no se vende", "Revisá foto, precio o descripción."],
  quiet: ["Se venden solos", "Menos visitas pero compran. Mostralos más."],
  low: ["Poco interés", "Menos visitas y pocas ventas."],
  few: ["Pocas visitas todavía", `Menos de ${MAP_MIN_VIEWS} visitas: todavía no se puede decir.`],
};
const MAP_ZONES = ["star", "stuck", "quiet", "low"] as const;
/** The map needs this many products with enough visits before it says anything. */
const MAP_MIN_PRODUCTS = 3;

function ProductMap({ items, split }: Pick<Behavior["products"], "items" | "split">) {
  const placed = items.filter(item => item.zone !== "few");
  const W = 560, H = 340, L = 40, T = 30, B = 28;
  const maxViews = Math.max(1, ...placed.map(item => item.views)) * 1.08;
  const maxRate = Math.max(0.01, split.rate * 2, ...placed.map(item => item.sold / item.views)) * 1.15;
  const x = (views: number) => L + views / maxViews * (W - L - 10);
  const y = (rate: number) => T + (1 - Math.min(rate, maxRate) / maxRate) * (H - T - B);
  const midX = x(split.views), midY = y(split.rate);
  // Names only for the most visited, and never on top of one already written.
  const labels: { x: number; y: number }[] = [];
  return <svg viewBox={`0 0 ${W} ${H + 14}`} className="h-auto w-full" role="img" aria-label="Productos según visitas y ventas por visita; la lista está debajo">
    <rect x={L} y={T} width={W - L - 10} height={H - T - B} rx="10" className="fill-sf-canvas" />
    <line x1={midX} y1={T} x2={midX} y2={H - B} strokeDasharray="4 4" className="stroke-sf-border" />
    <line x1={L} y1={midY} x2={W - 10} y2={midY} strokeDasharray="4 4" className="stroke-sf-border" />
    <text x={L + 8} y={T - 10} className="fill-sf-heading text-[13px] font-bold">{ZONES.quiet[0]}</text>
    <text x={W - 12} y={T - 10} textAnchor="end" className="fill-sf-olive text-[13px] font-bold">{ZONES.star[0]}</text>
    <text x={L + 8} y={H - B - 10} className="fill-sf-muted text-[13px] font-bold">{ZONES.low[0]}</text>
    <text x={W - 12} y={H - B - 10} textAnchor="end" className="fill-sf-warning text-[13px] font-bold">{ZONES.stuck[0]}</text>
    {placed.map((item, index) => {
      const cx = x(item.views), cy = y(item.sold / item.views), right = cx > W - 130;
      const ly = cy + (cy < T + 20 ? 18 : -10), lx = right ? cx - 10 : cx + 10;
      const free = index < 8 && !labels.some(other => Math.abs(other.y - ly) < 16 && Math.abs(other.x - lx) < 150);
      if (free) labels.push({ x: lx, y: ly });
      return <g key={item.id}>
        <circle cx={cx} cy={cy} r={6 + Math.sqrt(item.sold) * 1.6} strokeWidth="2"
          className={item.zone === "stuck" ? "fill-sf-warning-soft stroke-sf-warning" : "fill-sf-olive stroke-sf-surface"}>
          <title>{`${item.name}: ${count(item.views, "visita", "visitas")} · ${count(item.sold, "vendido", "vendidos")}`}</title></circle>
        {free ? <text x={lx} y={ly} textAnchor={right ? "end" : "start"} className="fill-sf-heading text-[11px] font-semibold">
          {item.name.length > 22 ? `${item.name.slice(0, 21)}…` : item.name}</text> : null}
      </g>;
    })}
    <text x={(W + L) / 2} y={H + 8} textAnchor="middle" className="fill-sf-muted text-[11px]">más visitas →</text>
    <text x="12" y={(H - B) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(H - B) / 2})`} className="fill-sf-muted text-[11px]">más ventas por visita →</text>
  </svg>;
}

/** Block 3: each product placed by visits and sales per visit, the categories in plain counts, and stock nobody opened. */
export async function BehaviorProducts() {
  const data = await load();
  if (!data) return <Block id="productos" title="Qué miran y qué compran"><Panel>{readError}</Panel></Block>;
  const { items, split, categories, unseen } = data.products;
  const placed = items.filter(item => item.zone !== "few").length;
  const widest = Math.max(1, ...categories.map(row => row.views));
  // Until enough products have visits, the panel is the list of most viewed products, without zones.
  const showMap = placed >= MAP_MIN_PRODUCTS;
  const unseenNote = unseen.count ? <p className="text-sm text-sf-muted">{`${count(unseen.count, "producto con stock no tuvo", "productos con stock no tuvieron")} ninguna visita.`}</p> : null;
  const table = <>
    <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><caption className="sr-only">Productos más mirados</caption>
      <thead><tr>{["Producto", "Lo vieron", "Al carrito", "Vendidos", "Stock hoy"].map((h, i) => <th key={h} scope="col" className={`border-b border-sf-border p-2 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
      <tbody>{items.map(row => <tr key={row.id}>
        <th scope="row" className={`${cell} font-normal`}><span className="font-semibold">{row.name}</span>{showMap ? <span className="block text-xs text-sf-muted">{ZONES[row.zone][0]}</span> : null}</th>
        <td className={`${cell} text-right tabular-nums`}>{number.format(row.views)}</td><td className={`${cell} text-right tabular-nums`}>{number.format(row.carts)}</td>
        <td className={`${cell} text-right tabular-nums`}>{number.format(row.sold)}</td>
        <td className={`${cell} text-right tabular-nums ${row.stock ? "" : "font-semibold text-sf-warning"}`}>{row.stock ? number.format(row.stock) : "Sin stock"}</td></tr>)}</tbody>
    </table></div><p className="mt-2 text-xs text-sf-muted">Vendidos: unidades de todos los canales (web, WhatsApp y local).</p>
  </>;
  return <Block id="productos" title="Qué miran y qué compran" aside="Últimos 30 días">
    <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
      <Panel title={showMap ? "Cada punto es un producto" : "Productos más mirados"}>
        {showMap ? <>
          <ProductMap items={items} split={split} />
          <dl className="grid gap-2.5 sm:grid-cols-2">{MAP_ZONES.map(zone => <div key={zone} className="rounded-xl bg-sf-canvas px-3.5 py-3">
            <dt className={`font-semibold ${zone === "stuck" ? "text-sf-warning" : ""}`}>{ZONES[zone][0]}</dt>
            <dd className="text-sm text-sf-muted">{ZONES[zone][1]}</dd>
          </div>)}</dl>
          {unseenNote}
          <details><summary className="cursor-pointer text-sm font-semibold text-sf-olive">Ver como tabla</summary><div className="mt-3">{table}</div></details>
        </> : items.length ? <>
          {table}
          <p className="text-xs text-sf-muted">{`El mapa por zonas aparece cuando ${MAP_MIN_PRODUCTS} productos tengan ${MAP_MIN_VIEWS} visitas o más.`}</p>
          {unseenNote}
        </> : <><Empty>Todavía no hay visitas medidas a productos.</Empty>{unseenNote}</>}
        {unseen.items.length ? <details><summary className="cursor-pointer text-sm font-semibold text-sf-olive">{`Con stock y sin visitas: ver ${unseen.count > unseen.items.length ? `los ${unseen.items.length} con más stock` : unseen.items.length === 1 ? "el producto" : `los ${unseen.items.length}`}`}</summary>
          <ol className="mt-2 grid gap-1 text-sm">{unseen.items.map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-sf-canvas px-3 py-2">
            <span className="min-w-0 break-words font-semibold">{row.name}</span><span className="text-sf-muted">{`stock ${number.format(row.stock)}`}</span></li>)}</ol></details> : null}
      </Panel>
      <Panel title="Por categoría">
        <p className="text-xs text-sf-muted">Visitas a la web, veces que lo agregaron al carrito y unidades vendidas por todos los canales</p>
        {categories.length ? <ul className="grid gap-4">{categories.map(row => <li key={row.name} className="grid gap-1 text-sm">
          <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-semibold">{row.name}</span>
            <span className="text-xs text-sf-muted tabular-nums">{`${count(row.views, "visita", "visitas")} · ${number.format(row.carts)} al carrito · ${count(row.sold, "vendido", "vendidos")}`}</span></span>
          <span aria-hidden="true" className="h-2 rounded-full bg-sf-canvas"><span className="block h-2 rounded-full bg-sf-olive" style={{ width: `${row.views / widest * 100}%` }} /></span>
        </li>)}</ul> : <Empty>Sin visitas ni ventas en el período.</Empty>}
      </Panel>
    </div>
  </Block>;
}

/** Block 4: store visits by weekday and hour, with the busiest slot named. */
export async function BehaviorHours() {
  const data = await load();
  if (!data) return <Block id="cuando-entran" title="Cuándo entran"><Panel>{readError}</Panel></Block>;
  const { cells, total, peak } = data.hours;
  const measured = data.week.measuredDays;
  const active = cells.flatMap(row => row.flatMap((visits, hour) => visits ? [hour] : []));
  const first = active.length ? Math.min(...active) : 0;
  const hours = active.length ? Array.from({ length: Math.max(...active) - first + 1 }, (_, i) => first + i) : [];
  const max = Math.max(1, ...cells.flat());
  const perDay = (rows: number[][]) => rows.flat().reduce((n, v) => n + v, 0) / rows.length;
  const week = perDay(cells.slice(0, 5)), weekend = perDay(cells.slice(5));
  const weekendNote = week && Math.round(Math.abs(weekend - week) / week * 100)
    ? ` Los fines de semana hay un ${Math.round(Math.abs(weekend - week) / week * 100)} % ${weekend < week ? "menos" : "más"} de visitas por día.` : "";
  return <Block id="cuando-entran" title="Cuándo entran" aside={<Link className={link} href="/admin/analytics/rotacion#horarios">Comparar con los horarios de venta</Link>}>
    <Panel>
      {total ? <div className="overflow-x-auto"><table className="border-separate border-spacing-1 text-center text-xs"><caption className="sr-only">Visitas por día de la semana y hora, últimos 30 días</caption>
        <thead><tr><th scope="col" className="p-1 text-left"><span className="sr-only">Día</span></th>{hours.map(hour => <th key={hour} scope="col" className="p-1 font-normal text-sf-muted">{hour}</th>)}</tr></thead>
        <tbody>{cells.map((row, day) => <tr key={day}><th scope="row" className="p-1 pr-2 text-left font-semibold">{WEEKDAYS[day].slice(0, 3)}</th>{hours.map(hour => {
          const visits = row[hour], ratio = visits / max, isPeak = peak?.weekday === day && peak.hour === hour;
          return <td key={hour} title={`${WEEKDAYS[day]} ${hourLabel(hour)}: ${count(visits, "visita", "visitas")}`}
            className={`h-7 min-w-8 rounded-md tabular-nums ${ratio > 0.5 ? "text-sf-surface" : "text-sf-heading"} ${isPeak ? "font-bold outline-2 outline-offset-1 outline-sf-warning" : ""}`}
            style={{ backgroundColor: visits ? `rgba(68,79,37,${(0.08 + 0.92 * ratio).toFixed(2)})` : "var(--color-sf-canvas)" }}>{visits || ""}</td>;
        })}</tr>)}</tbody></table></div> : <Empty>Todavía no hay visitas medidas por horario.</Empty>}
      {peak ? <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-sf-olive-soft px-4 py-3.5">
        <b className="text-lg text-sf-olive-strong">{`${WEEKDAYS[peak.weekday]} ${hourLabel(peak.hour)}`}</b>
        <span className="text-sm">{`es el momento con más visitas. Publicá un rato antes y tené el WhatsApp a mano.${weekendNote}`}</span>
      </div> : total ? <Empty>{`Con ${count(measured, "día medido", "días medidos")} todavía no se puede elegir el mejor horario: hacen falta ${BEHAVIOR_MIN_DAYS}, para ver cada día de la semana dos veces.`}</Empty> : null}
    </Panel>
  </Block>;
}

const STEP_LABELS: Record<DeviceStep, string> = { visita: "Entraron", product: "Vieron un producto", cart: "Agregaron al carrito", checkout: "Empezaron la compra", pedido: "Pidieron o pasaron a WhatsApp" };
const GAP_FROM: Record<DeviceStep, string> = { visita: "entran", product: "ven un producto", cart: "agregan al carrito", checkout: "empiezan la compra", pedido: "piden o pasan a WhatsApp" };
const GAP_TO: Record<DeviceStep, [string, string]> = {
  visita: ["entran", "la portada"], product: ["abren un producto", "la portada y el catálogo"], cart: ["lo agregan al carrito", "la ficha del producto"],
  checkout: ["empiezan la compra", "el carrito"], pedido: ["piden o pasan a WhatsApp", "el checkout"],
};

/** Block 5 (part): every buying step per 100 tabs that came in, phone against computer, naming where the phone loses most. */
export async function BehaviorFriction() {
  const [data, funnel] = await Promise.all([load(), getPurchaseFunnel().catch(() => null)]);
  if (!data) return <Panel title="Celular y computadora">{readError}</Panel>;
  const phone = data.devices.find(d => d.device === "movil"), compu = data.devices.find(d => d.device === "compu");
  const all = (phone?.steps.visita ?? 0) + (compu?.steps.visita ?? 0);
  if (!phone || !compu || !all) return <Panel title="Celular y computadora"><Empty>Todavía no hay visitas medidas por dispositivo.</Empty></Panel>;
  const { gap } = data;
  const lane = (device: typeof phone, step: DeviceStep, tone: string) => {
    const value = device.steps.visita ? device.steps[step] / device.steps.visita * 100 : 0;
    return <span className="relative block h-7 overflow-hidden rounded-lg bg-sf-canvas" title={count(device.steps[step], "pestaña", "pestañas")}>
      <span aria-hidden="true" className={`block h-full rounded-lg ${tone}`} style={{ width: `${Math.max(value, 1.5)}%` }} />
      <span className="absolute inset-0 flex items-center px-2.5 text-xs font-semibold tabular-nums">{device.steps.visita ? per100(value) : "—"}</span>
    </span>;
  };
  return <Panel title="Celular y computadora">
    <p className="text-xs text-sf-muted">De cada 100 que entran, cuántos llegan a cada paso</p>
    <div className="overflow-x-auto"><table className="w-full min-w-[480px] border-separate border-spacing-y-1.5 text-left text-sm"><caption className="sr-only">Pasos de compra cada 100 visitas, por tipo de dispositivo</caption>
      <thead><tr><th scope="col" className="w-44"><span className="sr-only">Paso</span></th>
        {[phone, compu].map(device => <th key={device.device} scope="col" className="px-1 font-semibold">{`${device.label} · ${Math.round(device.steps.visita / all * 100)} % de las visitas`}</th>)}</tr></thead>
      <tbody>{(Object.keys(STEP_LABELS) as DeviceStep[]).map(step => <tr key={step} className={gap?.to === step ? "bg-sf-warning-soft" : ""}>
        <th scope="row" className={`py-1 pr-3 font-normal ${gap?.to === step ? "rounded-l-lg pl-2 font-semibold text-sf-warning" : ""}`}>{STEP_LABELS[step]}</th>
        <td className="px-1">{lane(phone, step, "bg-sf-olive/55")}</td>
        <td className={`px-1 ${gap?.to === step ? "rounded-r-lg" : ""}`}>{lane(compu, step, "bg-sf-olive-soft")}</td>
      </tr>)}</tbody></table></div>
    {gap ? <p className="rounded-r-xl border-l-4 border-sf-warning bg-sf-warning-soft px-4 py-2.5 text-sm font-semibold text-sf-warning">
      {`Desde el celular, ${per100(gap.phone)} de cada 100 que ${GAP_FROM[gap.from]} ${GAP_TO[gap.to][0]}; desde la compu, ${per100(gap.compu)}. Ahí se pierde más: revisá ${GAP_TO[gap.to][1]} en el teléfono.`}
    </p> : <p className="text-sm text-sf-muted">{`Visitas que pidieron o pasaron a WhatsApp: celular ${pct(phone.conversion)}, computadora ${pct(compu.conversion)}.`}</p>}
    {funnel ? <p className="text-sm text-sf-muted">{[
      funnel.quoted ? count(funnel.quoted, "cotizó el envío", "cotizaron el envío") : null,
      `Desde el checkout de la web: ${count(funnel.web, "pedido", "pedidos")} (${number.format(funnel.paid)} ${funnel.paid === 1 ? "pagado" : "pagados"}) y ${count(funnel.whatsapp, "pasó", "pasaron")} a WhatsApp`,
    ].filter(Boolean).join(" · ")}. Las ventas que cerrás por WhatsApp o en el local no se pueden ligar a un dispositivo.</p> : null}
  </Panel>;
}

/** Block 5 (part): the out-of-stock inquiries, to decide what to restock first. */
export async function BehaviorInquiries() {
  const data = await load();
  return <Panel title="Consultas sin stock">
    {!data ? readError : data.inquiries.length ? <ol className="grid gap-1.5 text-sm">{data.inquiries.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sf-canvas px-3 py-2">
      <span className="min-w-0 break-words font-semibold">{item.name}</span>
      <span className="text-sf-muted tabular-nums">{`${count(item.inquiries, "consulta", "consultas")}${item.stock > 0 ? " · ya hay stock" : ""}`}</span>
    </li>)}</ol> : <Empty>Ninguna en el período.</Empty>}
  </Panel>;
}
