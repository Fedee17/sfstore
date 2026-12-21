import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { displayCents, listOptions, type HistoryParams } from "@/components/admin/commercial-history-ui";
import { LinkPending } from "@/components/admin/link-pending";
import { RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PurchaseFinder } from "@/components/admin/purchases/purchase-finder";
import { PurchaseTags, purchaseDay } from "@/components/admin/purchases/purchase-parts";
import { requireAdminSession } from "@/lib/admin-session";
import { checkoutAge } from "@/lib/admin/checkout-presentation";
import { adminMoney } from "@/lib/admin/money";
import { historyDetailHref, historyListHref, historyReadError } from "@/lib/admin/history-navigation";
import { purchaseItemsText } from "@/lib/admin/purchase-view";
import type { PurchaseFact } from "@/lib/commercial-reporting/contracts";
import { getCommercialList } from "@/services/commercial-history";
import { listPurchaseDrafts, type PurchaseDraftRow } from "@/services/purchase-detail";

/** «Ver más» keeps what was already on screen: page N shows the first N pages. */
const MAX_PAGES = 25;
const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
const supplier = (name: string | null | undefined) => name?.trim() || "Proveedor sin nombre";
function monthTitle(month: string, year: string) {
  const text = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "long", ...(month.startsWith(year) ? {} : { year: "numeric" }) }).format(new Date(month + "-01T12:00:00Z"));
  return text[0].toUpperCase() + text.slice(1);
}

function Header() {
  return <header className="flex flex-wrap items-center justify-between gap-3">
    <h1 className={adminUi.title}>Compras</h1>
    <Link href="/admin/compras/nueva" className={adminUi.primary}>Nueva compra</Link>
  </header>;
}

/** Drafts go first, apart: no search or filter hides them. */
function Drafts({ drafts, error, now }: { drafts: PurchaseDraftRow[]; error: string | null; now: string }) {
  if (error) return <p role="alert" className={adminUi.note + " mt-6"}>{error}</p>;
  if (!drafts.length) return null;
  return <section aria-labelledby="borradores" className="mt-6 rounded-[18px] border border-sf-olive/45 bg-sf-surface p-1.5 shadow-sf-lift">
    <h2 id="borradores" className="px-3.5 pt-3 pb-1 font-semibold sm:px-4">Falta confirmar {count(drafts.length, "compra", "compras")}</h2>
    <ul>{drafts.map(draft => <li key={draft.id} className={rowItem}><Link href={`/admin/compras/${draft.id}`} className={rowClass + " rounded-xl"}>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold wrap-anywhere">{supplier(draft.supplier_name_snapshot)}</span>
        <span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{purchaseItemsText(draft.purchase_items)} · {count(draft.total_units, "unidad", "unidades")}</span>
        {draft.missingCables ? <span className={adminUi.tag + " mt-1.5 bg-sf-warning-soft text-sf-warning"}>Falta indicar qué cables vinieron</span> : null}
      </span>
      <LinkPending />
      <RowFigure amount={adminMoney(Number(draft.total_cost))} detail={checkoutAge(draft.created_at, now)?.label.toLowerCase()} />
    </Link></li>)}</ul>
  </section>;
}

/** When a product was searched, the row says how many came and at how much each, this time. */
function searchedLine(purchase: PurchaseFact, search: string) {
  const term = search.trim().toLocaleLowerCase("es");
  const line = term ? purchase.lines.find(item => item.product_name_snapshot.toLocaleLowerCase("es").includes(term)) : undefined;
  if (!line) return null;
  const each = line.effective_unit_cost == null ? "sin costo registrado" : `a ${adminMoney(Number(line.effective_unit_cost))} con envío`;
  return `${line.product_name_snapshot}: ${count(line.quantity, "unidad", "unidades")} ${each}`;
}

function PurchaseRow({ purchase, href, search, year }: { purchase: PurchaseFact; href: string; search: string; year: string }) {
  const units = purchase.original.total_units ?? purchase.lines.reduce((sum, line) => sum + line.quantity, 0);
  return <li data-record-id={purchase.id} className={rowItem}><Link href={href} className={rowClass}>
    <span className="min-w-0 flex-1">
      <span className="block font-semibold wrap-anywhere">{supplier(purchase.original.supplier_name_snapshot)}</span>
      <span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{searchedLine(purchase, search) ?? `${purchaseItemsText(purchase.lines)} · ${count(units, "unidad", "unidades")}`}</span>
      <PurchaseTags purchase={purchase} />
    </span>
    <LinkPending />
    <RowFigure amount={displayCents(purchase.totalCents)} detail={purchaseDay(purchase.occurredOn, year)} />
  </Link></li>;
}

export default async function AdminPurchasesPage({ searchParams }: HistoryParams) {
  await requireAdminSession();
  const options = { ...listOptions("purchases", searchParams ? await searchParams : {}), settled: true };
  const now = new Date().toISOString(), year = now.slice(0, 4);
  const draftsRead = listPurchaseDrafts().then(
    rows => ({ rows, error: null }),
    (error: unknown) => ({ rows: [] as PurchaseDraftRow[], error: error instanceof Error ? error.message : "No se pudieron consultar las compras sin confirmar." }),
  );
  const shown = Math.min(Math.max(1, Math.trunc(options.page ?? 1) || 1), MAX_PAGES);
  const pagesRead = Promise.all(Array.from({ length: shown }, (_, index) => getCommercialList({ ...options, page: index + 1 }))).then(
    pages => ({ pages, error: null }),
    (error: unknown) => ({ pages: null, error }),
  );
  const [drafts, { pages, error }] = await Promise.all([draftsRead, pagesRead]);

  if (!pages) return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <Header />
    <Drafts drafts={drafts.rows} error={drafts.error} now={now} />
    <PurchaseFinder options={options}>
      <div className="mt-6"><p role="alert" className={adminUi.note}>{historyReadError(error)}</p>
        <Link href="/admin/compras" className={adminUi.secondary + " mt-4"}>Empezar de nuevo</Link></div>
    </PurchaseFinder>
  </section></main>;

  const last = pages.at(-1)!;
  const purchases = pages.flatMap(page => page.purchases), search = last.options.search ?? "";
  const narrowed = Boolean(search || last.options.origin !== "all" || last.options.from || last.options.to || last.options.date);
  const months = [...new Set(purchases.map(purchase => purchase.occurredOn.slice(0, 7)))];

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <Header />
    <Drafts drafts={drafts.rows} error={drafts.error} now={now} />
    <PurchaseFinder options={last.options}>
      {narrowed && last.total ? <p aria-live="polite" className="mt-4 text-sf-muted">{count(last.total, "compra", "compras")}</p> : null}
      {months.map(month => <section key={month} aria-labelledby={"mes-" + month} className="mt-6">
        <h2 id={"mes-" + month} className="px-1 font-semibold text-sf-muted">{monthTitle(month, year)}</h2>
        <ul className={adminUi.list + " mt-2"}>{purchases.filter(purchase => purchase.occurredOn.startsWith(month)).map(purchase =>
          <PurchaseRow key={purchase.id} purchase={purchase} search={search} year={year} href={historyDetailHref(`/admin/compras/${purchase.id}`, { ...last.options, page: last.page })} />)}</ul>
      </section>)}
      {last.total ? null : <div className={adminUi.empty + " mt-6"}>
        <p className="font-semibold text-sf-heading">{narrowed ? "No hay compras con esa búsqueda" : "Todavía no hay compras confirmadas"}</p>
        {narrowed ? <Link href="/admin/compras" className={adminUi.link + " mt-2 inline-flex"}>Ver todas</Link> : null}
      </div>}
      {purchases.length < last.total && last.page < MAX_PAGES ? <div className="mt-5 flex justify-center">
        <Link href={historyListHref(last.options, last.page + 1)} replace scroll={false} className={adminUi.secondary}>Ver más ({purchases.length} de {last.total})<LinkPending /></Link>
      </div> : null}
    </PurchaseFinder>
  </section></main>;
}
