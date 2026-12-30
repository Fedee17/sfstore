import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { VisitsBoard } from "@/components/admin/showroom/visits-board";
import { requireAdminSession } from "@/lib/admin-session";
import { showroomCalendar, type VisitRow } from "@/lib/showroom";
import { listShowroomVisits } from "@/services/showroom";

export default async function ShowroomVisitsPage() {
  await requireAdminSession();
  let rows: VisitRow[] | null = null;
  try { rows = await listShowroomVisits(); } catch { rows = null; }

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <h1 className={adminUi.title}>Turnos</h1>
    {rows ? <VisitsBoard rows={rows} calendar={showroomCalendar(new Date())} />
      : <p role="alert" className={dangerNote + " mt-6"}>No pudimos leer los turnos. Puede haber alguno agendado. Recargá y probá de nuevo.</p>}
  </section></main>;
}
