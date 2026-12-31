"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { brand, brandLinks } from "@/lib/brand";
import { VISIT_NAME_MAX, visitLabel, visitPhone, type ShowroomDay, type VisitStatus } from "@/lib/showroom";
import { buildVisitWhatsAppUrl } from "@/lib/whatsapp";
import styles from "./home-visits.module.css";

const problems: Record<Exclude<VisitStatus, "booked"> | "failed", string> = {
  taken: "Ese horario se acaba de ocupar. Elegí otro.",
  limit: "Ya tenés dos turnos con ese WhatsApp. Escribinos para cambiarlos.",
  busy: "No pudimos tomar el turno. Escribinos por WhatsApp y lo coordinamos.",
  failed: "No pudimos guardar el turno. Probá de nuevo.",
};

/** «Agendá tu visita» (owner request 30/12/2026): day, time, and the button that saves it and opens WhatsApp. */
export function HomeVisits({ days: initial }: { days: ShowroomDay[] }) {
  const [days, setDays] = useState(initial);
  const [date, setDate] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [wrong, setWrong] = useState<"name" | "phone" | null>(null);
  const [sending, setSending] = useState(false);
  const [booked, setBooked] = useState<{ label: string; url: string } | null>(null);
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => { if (booked) done.current?.focus(); }, [booked]);

  const day = days.find(item => item.date === date);
  const slot = day?.slots.find(item => item.startsAt === startsAt);

  // Saturdays the showroom opens anyway: a booking is optional.
  const walkIn = Boolean(day && brand.visitHours.some(hours => hours.walkIn && (hours.days as readonly number[]).includes(new Date(`${day.date}T12:00:00Z`).getUTCDay())));

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !slot) return;
    const missing = name.trim().length < 2 ? "name" : !visitPhone(phone) ? "phone" : null;
    setWrong(missing);
    if (missing) {
      setError(missing === "name" ? "Ingresá tu nombre." : "Ingresá el WhatsApp con característica, sin 0 ni 15.");
      (event.currentTarget.elements.namedItem(missing) as HTMLInputElement | null)?.focus();
      return;
    }
    // The tab opens with the click, or the browser blocks it; on a phone WhatsApp opens over this same page.
    const tab = window.matchMedia("(pointer: coarse)").matches ? null : window.open("", "_blank");
    if (tab) tab.opener = null;
    setSending(true); setError("");
    let problem: keyof typeof problems = "failed";
    try {
      const response = await fetch("/api/turnos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ startsAt: slot.startsAt, name, phone }) });
      const result = response.ok ? await response.json() as { status: VisitStatus; days?: ShowroomDay[] } : null;
      if (result?.status === "booked") {
        const label = visitLabel(slot.startsAt), url = buildVisitWhatsAppUrl({ label, name: name.trim() });
        setBooked({ label, url });
        if (tab) tab.location.href = url; else window.location.assign(url);
        return;
      }
      if (result) problem = result.status;
      if (result?.days) { setDays(result.days); setStartsAt(null); }
    } catch { /* Shown as «failed»: trying again never books twice. */ }
    finally { setSending(false); }
    tab?.close();
    setError(problems[problem]);
  }

  const invalid = error ? wrong : null;
  const problem = error ? <p id="turnos-error" role="alert" className={styles.error}>{error}</p> : null;

  return <section id="turnos" aria-labelledby="turnos-title" className={styles.section}>
    <div className={styles.panel}>
      {booked ? <div ref={done} tabIndex={-1} role="status" className={styles.done}>
        <div>
          <h2 id="turnos-title" className={styles.title}>Te esperamos el {booked.label}</h2>
          <p className={styles.lead}>Mandanos el mensaje de WhatsApp para confirmarlo. Estamos en <a href={brandLinks.maps} target="_blank" rel="noopener noreferrer">{brand.location.streetAddress}<span className="sr-only"> (abre el mapa en una pestaña nueva)</span></a>.</p>
        </div>
        <a href={booked.url} target="_blank" rel="noopener noreferrer" className={styles.action}>Abrir WhatsApp<span className="sr-only"> (abre una pestaña nueva)</span></a>
      </div> : <>
        <div className={styles.head}>
          <div className={styles.intro}>
            <h2 id="turnos-title" className={styles.title}>Agendá tu visita al showroom</h2>
            <p className={styles.lead}>Elegí el día y te esperamos en {brand.location.streetAddress}.</p>
          </div>
          <ul className={styles.days} aria-label="Días con turnos">{days.map(item => <li key={item.date}>
            <button type="button" aria-pressed={item.date === date} onClick={() => { setDate(item.date); setStartsAt(null); setError(""); }} className={styles.day}>
              <span>{item.weekday}</span><strong>{item.day}</strong><span>{item.month}</span>
            </button>
          </li>)}</ul>
        </div>
        {day ? <p id="turnos-horario" className={styles.step}>¿A qué hora venís el {day.weekday} {day.day}?{walkIn ? <small>También podés venir sin turno.</small> : null}</p> : null}
        {day ? <ul className={styles.times} aria-labelledby="turnos-horario">{day.slots.map(item => <li key={item.startsAt}>
          <button type="button" aria-pressed={item.startsAt === startsAt} onClick={() => { setStartsAt(item.startsAt); setError(""); }} className={styles.time}>{item.time}</button>
        </li>)}</ul> : null}
        {slot ? <form noValidate onSubmit={confirm} className={styles.form}>
          <label>Nombre<input name="name" autoComplete="name" maxLength={VISIT_NAME_MAX} value={name} aria-invalid={invalid === "name" || undefined} aria-describedby={invalid === "name" ? "turnos-error" : undefined} onChange={event => { setName(event.target.value); if (invalid === "name") setError(""); }} /></label>
          <label>WhatsApp<input name="phone" type="tel" autoComplete="tel" maxLength={40} placeholder="3564…" value={phone} aria-invalid={invalid === "phone" || undefined} aria-describedby={invalid === "phone" ? "turnos-error" : undefined} onChange={event => { setPhone(event.target.value); if (invalid === "phone") setError(""); }} /></label>
          {problem}
          <button type="submit" disabled={sending} className={styles.action}>{sending ? "Reservando…" : "Confirmar por WhatsApp"}</button>
        </form> : null}
        {slot ? null : problem}
      </>}
    </div>
  </section>;
}
