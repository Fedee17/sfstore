"use client";

import Link from "next/link";
import { useState } from "react";
import { markReminded } from "@/app/admin/turnos/actions";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";
import { visitReminderUrl } from "@/lib/admin/visit-reminder";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { visitTime, type VisitRow, visitNeedsReminder } from "@/lib/showroom";

/** Opens the reminder already written. The day before the visit it also leaves it as reminded. */
export function VisitMessageLink({ visit, className, label, children }: { visit: VisitRow; className: string; label?: string; children: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  const url = visitReminderUrl(visit);
  if (!url) return null;
  const remind = async () => {
    if (!visitNeedsReminder(visit, commercialDate(new Date().toISOString()))) return;
    setFailed(false);
    try { setFailed(Boolean((await markReminded(visit.starts_at)).error)); } catch { setFailed(true); }
  };
  return <>
    <Link href={url} prefetch={false} target="_blank" rel="noopener noreferrer" aria-label={label} onClick={remind} className={className}>{children}</Link>
    {failed ? <p role="alert" className="w-full text-[.9375rem] font-medium text-sf-danger">No se guardó como recordado.</p> : null}
  </>;
}

/** Panel home: who comes tomorrow and still has no reminder (owner request 30/12/2026). */
export function VisitReminders({ title, visits }: { title: string; visits: readonly VisitRow[] }) {
  return <div className="bg-sf-olive-soft/40 px-3.5 pt-3.5 pb-2.5 sm:px-[18px]">
    <p className="flex items-center gap-2 font-semibold"><span aria-hidden="true" className="text-sf-olive"><AdminIcon name="calendar" /></span>{title}</p>
    <ul className="mt-1.5">{visits.map(visit => <li key={visit.starts_at} className="flex flex-wrap items-center gap-x-3 py-1.5">
      <span className={adminUi.tag + " bg-sf-surface text-sf-deep tabular-nums"}>{visitTime(visit.starts_at)}</span>
      <span className="min-w-0 flex-1 font-medium wrap-anywhere">{visit.name}</span>
      <VisitMessageLink visit={visit} className={adminUi.primary} label={`Recordarle el turno a ${visit.name} por WhatsApp`}>Recordarle</VisitMessageLink>
    </li>)}</ul>
  </div>;
}
