import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { ChargerComponentsPreview } from "@/components/admin/purchases/charger-components-preview";
import { requireAdminSession } from "@/lib/admin-session";
import { adminMoneyFromCents } from "@/lib/admin/money";
import { planChargerComponents, type ChargerComponentPlan } from "@/lib/purchases/charger-components";
import { assertCurrentCommercialOperation } from "@/services/commercial-history-guards";
import { getPurchaseById } from "@/services/purchases";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ComponentsPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ line?: string }>;
}) {
  await requireAdminSession();
  const { id } = await params;
  const { line } = await searchParams;
  let plan: ChargerComponentPlan | undefined;
  let heading = "";
  let error: string | undefined;
  try {
    if (![id, line].every(value => value && uuid.test(value))) throw new Error("Seleccioná la compra y su línea de cargadores.");
    await assertCurrentCommercialOperation("purchases", id);
    const purchase = await getPurchaseById(id);
    if (!purchase) throw new Error("No se encontró la compra.");
    plan = planChargerComponents(purchase, line!);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(purchase.purchase_date ?? "") ? new Intl.DateTimeFormat("es-AR", { timeZone: "UTC" }).format(new Date(purchase.purchase_date + "T12:00:00Z")) : null;
    heading = [purchase.supplier_name_snapshot, date, adminMoneyFromCents(plan.original.total)].filter(Boolean).join(" · ");
  } catch {
    error = "Esta cuenta sólo sirve para la compra de 20 cargadores y 9 vapers, y sus importes no cierran. No se cambió nada.";
  }
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className="mx-auto max-w-[1000px] px-4 pt-5 pb-16 sm:px-8 lg:pt-9">
    <Link className="-ml-1 inline-flex min-h-11 items-center font-semibold text-sf-muted hover:text-sf-heading" href={`/admin/compras/${id}`}>Volver a la compra</Link>
    <h1 className="mt-2 text-[1.75rem] leading-tight font-bold tracking-[-.035em] lg:text-[2.125rem]">Cuánto costó cada pieza</h1>
    {heading ? <p className="mt-1.5 text-sf-muted">{heading}</p> : null}
    {error ? <p role="alert" className="mt-5 rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger">{error}</p> : plan ? <ChargerComponentsPreview plan={plan} /> : null}
  </section></main>;
}
