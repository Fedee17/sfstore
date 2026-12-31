"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { cancelVisit, setTimesClosed, type VisitActionResult } from "@/app/admin/turnos/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerButton, dangerNote, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { VisitMessageLink } from "@/components/admin/showroom/visit-message-link";
import { successNote } from "@/components/admin/prices/price-parts";
import { buyerWhatsApp } from "@/lib/admin/checkout-presentation";
import { countLabel } from "@/lib/admin/price-groups";
import { visitLabel, type ShowroomDay, type VisitRow } from "@/lib/showroom";

type Notice = { tone: "ok" | "error"; text: string; whatsapp?: string | null } | null;
const at = (value: string) => Date.parse(value);
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** «Turnos» (owner request 30/12/2026): who comes to the showroom, and which times are not offered. */
export function VisitsBoard({ rows, calendar }: { rows: VisitRow[]; calendar: ShowroomDay[] }) {
  const [saving, startTransition] = useTransition();
  const [notice, setNotice] = useState<Notice>(null);
  const [visitAt, setVisitAt] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [date, setDate] = useState<string | null>(null);

  const visits = rows.filter(row => !row.closed);
  const byTime = new Map(rows.map(row => [at(row.starts_at), row]));
  const visit = visits.find(row => row.starts_at === visitAt);
  const day = calendar.find(item => item.date === date);
  const freeOf = (item: ShowroomDay) => item.slots.filter(slot => !byTime.has(at(slot.startsAt)));
  const message = (row: VisitRow, body: string) => buyerWhatsApp({ name: row.name, phone: row.phone }, body).whatsappUrl;
  const run = (action: () => Promise<VisitActionResult>, done: () => void) => startTransition(async () => {
    const result = await action();
    if (result.error) setNotice({ tone: "error", text: result.error }); else done();
  });
  const setClosed = (times: string[], closed: boolean) => run(() => setTimesClosed(times, closed), () => setNotice(null));

  return <div>
    {notice && !visit && !day ? <p role={notice.tone === "error" ? "alert" : "status"} className={(notice.tone === "error" ? dangerNote : successNote) + " mt-5"}>{notice.text}{notice.whatsapp ? <> <Link href={notice.whatsapp} prefetch={false} target="_blank" rel="noopener noreferrer" className={adminUi.link}>Avisarle por WhatsApp</Link></> : null}</p> : null}

    {visits.length ? <ul className={adminUi.list + " mt-6"}>{visits.map(row => <li key={row.starts_at} className={rowItem}>
      <button type="button" aria-haspopup="dialog" onClick={() => { setNotice(null); setConfirming(false); setVisitAt(row.starts_at); }} className={rowClass}>
        <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{row.name}</span><span className="block text-[.9375rem] text-sf-muted">{upper(visitLabel(row.starts_at))}</span></span>
        {row.reminded_at ? <span className={adminUi.tag + " bg-sf-olive-soft text-sf-deep"}>Recordado</span> : null}
      </button>
    </li>)}</ul> : <div className={adminUi.empty + " mt-6"}><p className="font-semibold text-sf-heading">Nadie agendó todavía</p><p>Cuando alguien reserve en la web, aparece acá.</p></div>}

    <section aria-labelledby="turnos-horarios" className="mt-10">
      <h2 id="turnos-horarios" className={adminUi.subtitle}>Horarios que ofrece la web</h2>
      <ul className={adminUi.list + " mt-3"}>{calendar.map(item => {
        const free = freeOf(item).length;
        return <li key={item.date} className={rowItem}><button type="button" aria-haspopup="dialog" onClick={() => { setNotice(null); setDate(item.date); }} className={rowClass}>
          <span className="min-w-0 flex-1 font-semibold">{upper(item.weekday)} {item.day} {item.month}</span>
          <span className={adminUi.tag + (free ? " bg-sf-olive-soft text-sf-deep" : " bg-sf-bronze-soft text-sf-heading")}>{free ? countLabel(free, "libre", "libres") : "Sin lugar"}</span>
        </button></li>;
      })}</ul>
    </section>

    <SidePanel id="turno-detalle" title={visit?.name ?? ""} subtitle={visit ? upper(visitLabel(visit.starts_at)) : null} open={Boolean(visit)} onClose={() => setVisitAt(null)}>
      {visit ? <div className="grid gap-4">
        {notice ? <p role="alert" className={dangerNote}>{notice.text}</p> : null}
        <p className="text-sf-muted">WhatsApp: <span className="text-sf-heading tabular-nums">{visit.phone}</span></p>
        <VisitMessageLink visit={visit} className={adminUi.primary}>Escribirle por WhatsApp</VisitMessageLink>
        {confirming ? <div className="grid gap-3"><p>El horario vuelve a ofrecerse en la web.</p><div className="flex flex-wrap items-center gap-2.5">
          <button type="button" disabled={saving} className={dangerButton} onClick={() => run(() => cancelVisit(visit.starts_at), () => {
            setNotice({ tone: "ok", text: `Turno de ${visit.name} cancelado.`, whatsapp: message(visit, `Tuvimos que cancelar tu turno del ${visitLabel(visit.starts_at)}. ¿Te queda bien otro día?`) });
            setVisitAt(null);
          })}>{saving ? "Cancelando…" : "Sí, cancelar el turno"}</button>
          <button type="button" className={adminUi.secondary} onClick={() => setConfirming(false)}>Volver</button>
        </div></div> : <button type="button" className={dangerButton} onClick={() => setConfirming(true)}>Cancelar el turno</button>}
      </div> : null}
    </SidePanel>

    <SidePanel id="turnos-dia" title={day ? `${upper(day.weekday)} ${day.day} ${day.month}` : ""} subtitle="Tocá un horario para dejar de ofrecerlo." open={Boolean(day)} onClose={() => setDate(null)}
      footer={day ? (freeOf(day).length ? <button type="button" disabled={saving} className={adminUi.secondary} onClick={() => setClosed(freeOf(day).map(slot => slot.startsAt), true)}>Cerrar todo el día</button>
        : day.slots.some(slot => byTime.get(at(slot.startsAt))?.closed) ? <button type="button" disabled={saving} className={adminUi.secondary} onClick={() => setClosed(day.slots.filter(slot => byTime.get(at(slot.startsAt))?.closed).map(slot => slot.startsAt), false)}>Volver a abrir el día</button> : null) : null}>
      {day ? <>
        {notice ? <p role="alert" className={dangerNote + " mb-4"}>{notice.text}</p> : null}
        <ul className="grid grid-cols-2 gap-2.5">{day.slots.map(slot => {
          const row = byTime.get(at(slot.startsAt)), booked = row && !row.closed;
          return <li key={slot.startsAt} className="grid"><button type="button" disabled={saving || Boolean(booked)} aria-pressed={!row} onClick={() => setClosed([slot.startsAt], !row)} className={adminUi.choice + " tabular-nums disabled:opacity-60"}>
            {slot.time}<span className="block text-sm font-normal text-sf-muted wrap-anywhere">{booked ? row.name : row ? "Cerrado" : "Libre"}</span>
          </button></li>;
        })}</ul>
      </> : null}
    </SidePanel>
  </div>;
}
