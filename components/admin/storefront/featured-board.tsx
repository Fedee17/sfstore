"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { placeFeaturedProduct, resetFeaturedOrder, setPublicationFeatured, type FeaturedActionResult } from "@/app/admin/configuracion/destacados/actions";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote, Facts, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { successNote } from "@/components/admin/prices/price-parts";
import { adminMoney } from "@/lib/admin/money";
import { moveTo, type FeaturedItem, type FeaturedPlan, type FeaturedReason } from "@/lib/admin/home-featured-view";

type Panel = { kind: "item"; id: string } | { kind: "add" } | { kind: "reset" } | null;
type Drag = { id: string; start: number; dy: number; to: number };

const HINT: Record<FeaturedReason, string> = {
  "Sin stock": "Vuelve a entrar cuando tenga stock.",
  "Falta foto": "Cargale una foto en su ficha.",
  "Falta precio": "Cargale el precio en su ficha.",
  "No es perfume": "Esta fila es sólo de perfumes. Los mates y termos destacados salen primeros en Ritual Matero.",
};
export const price = (item: FeaturedItem) => item.price ? (item.priceFrom ? "Desde " : "") + adminMoney(item.price) : "Sin precio";
export const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
const warnTag = adminUi.tag + " bg-sf-warning-soft text-sf-warning";
// «No es perfume» is not a problem to fix: a quiet sand tag, still readable (heading on bronze-soft, over 4.5:1).
const reasonTag = (reason?: FeaturedReason) => reason === "No es perfume" ? adminUi.tag + " bg-sf-bronze-soft text-sf-heading" : warnTag;

export function Thumb({ item, small }: { item: FeaturedItem; small?: boolean }) {
  return <span className={adminUi.thumb + (small ? " opacity-70 lg:size-[46px]" : "")}>{item.image
    ? <img src={item.image} alt="" loading="lazy" className="size-full object-cover" />
    : <span aria-hidden="true" className="font-semibold">{item.name.trim().charAt(0).toUpperCase()}</span>}</span>;
}

/**
 * «Destacados» (owner approval 21/12/2026): the perfume row of the home as it really is. The most visited lead on
 * their own; the rest move with the handle (drag, or arrows from the keyboard) or from each product's panel.
 */
export function FeaturedBoard({ plan, limit }: { plan: FeaturedPlan; limit: number }) {
  const viewedRows = plan.shown.filter(row => row.viewed);
  const movable = plan.shown.filter(row => !row.viewed).map(row => row.id);
  const [order, setOrder] = useOptimistic(movable);
  const [, startTransition] = useTransition();
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [voice, setVoice] = useState("");
  const [query, setQuery] = useState("");
  const [drag, setDrag] = useState<Drag | null>(null);
  const focusGrip = useRef<string | null>(null);

  const byId = new Map([...plan.shown, ...plan.blocked, ...plan.candidates].map(item => [item.id, item]));
  const rows = [...viewedRows, ...order.flatMap(id => byId.get(id) ?? [])];
  const inside = rows.slice(0, limit), outside = rows.slice(limit);

  useEffect(() => {
    if (!focusGrip.current) return;
    document.querySelector<HTMLElement>(`[data-grip="${focusGrip.current}"]`)?.focus();
    focusGrip.current = null;
  });
  // Escape drops a dragged product back where it was.
  const dragging = Boolean(drag);
  useEffect(() => {
    if (!dragging) return;
    const cancel = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") setDrag(null); };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [dragging]);

  function run(action: () => Promise<FeaturedActionResult>, done: string, after?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (result.error) return setNotice({ tone: "error", text: result.error });
      setNotice(null);
      setVoice(done);
      after?.();
    });
  }

  function move(id: string, to: number) {
    const next = moveTo(order, id, to);
    if (!next || next.indexOf(id) === order.indexOf(id)) return;
    const at = next.indexOf(id), place = viewedRows.length + at + 1;
    startTransition(async () => {
      setOrder(next);
      const result = await placeFeaturedProduct(id, at);
      if (result.error) return setNotice({ tone: "error", text: result.error });
      setNotice(null);
      setVoice(`${byId.get(id)?.name}: lugar ${place}, ${place <= limit ? "se ve en la portada" : "queda afuera"}.`);
    });
  }

  function onGripKey(event: KeyboardEvent, id: string) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    focusGrip.current = id;
    move(id, order.indexOf(id) + (event.key === "ArrowUp" ? -1 : 1));
  }
  function onGripDown(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ id, start: event.clientY + window.scrollY, dy: 0, to: order.indexOf(id) });
  }
  function onGripMove(event: PointerEvent<HTMLButtonElement>) {
    if (!drag) return;
    if (event.clientY < 70) window.scrollBy(0, -12);
    else if (event.clientY > window.innerHeight - 70) window.scrollBy(0, 12);
    const others = [...document.querySelectorAll<HTMLElement>("[data-movable]")].filter(row => row.dataset.movable !== drag.id);
    const to = others.filter(row => { const box = row.getBoundingClientRect(); return box.top + box.height / 2 < event.clientY; }).length;
    setDrag({ ...drag, dy: event.clientY + window.scrollY - drag.start, to });
  }
  function onGripUp() {
    if (drag) move(drag.id, drag.to);
    setDrag(null);
  }

  const others = drag ? order.filter(id => id !== drag.id) : [];
  const lineBefore = drag && drag.to !== order.indexOf(drag.id) ? others[drag.to] : undefined;
  const lineAfter = drag && drag.to !== order.indexOf(drag.id) && drag.to >= others.length ? others.at(-1) : undefined;

  function row(item: FeaturedItem, place: number) {
    const out = place > limit, lifted = drag?.id === item.id;
    return <li key={item.id} data-movable={item.viewed ? undefined : item.id} className={rowItem + " relative flex items-center bg-sf-surface" + (lifted ? " z-10 rounded-xl shadow-sf-lift" : "")} style={lifted ? { transform: `translateY(${drag.dy}px)` } : undefined}>
      {lineBefore === item.id ? <span aria-hidden="true" className="absolute inset-x-0 -top-0.5 z-20 h-[3px] rounded-full bg-sf-olive" /> : null}
      <button type="button" aria-haspopup="dialog" onClick={() => setPanel({ kind: "item", id: item.id })} className={rowClass + " flex-1"}>
        <span className={"w-7 shrink-0 text-center tabular-nums " + (out ? "font-medium text-sf-muted" : "text-xl font-bold text-sf-olive")}>{place}</span>
        <Thumb item={item} small={out} />
        <span className="min-w-0 flex-1">
          <span className={"block leading-snug wrap-anywhere " + (out ? "font-medium" : "font-semibold")}>{item.name}</span>
          <span className="block text-[.9375rem] text-sf-muted tabular-nums">{price(item)}</span>
        </span>
      </button>
      {item.viewed ? <span className={adminUi.tag + " mr-3.5 bg-sf-olive-soft text-sf-deep sm:mr-4"}>Muy visitado</span>
        : <button type="button" data-grip={item.id} aria-label={`Mover ${item.name}, lugar ${place} de ${rows.length}. Usá las flechas arriba y abajo`}
          onKeyDown={event => onGripKey(event, item.id)} onPointerDown={event => onGripDown(event, item.id)} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={() => setDrag(null)}
          className={"mr-1.5 grid size-11 shrink-0 touch-none place-items-center rounded-xl text-sf-muted hover:bg-sf-olive-soft focus-visible:outline-2 focus-visible:outline-sf-olive " + (lifted ? "cursor-grabbing" : "cursor-grab")}><AdminIcon name="menu" /></button>}
      {lineAfter === item.id ? <span aria-hidden="true" className="absolute inset-x-0 -bottom-0.5 z-20 h-[3px] rounded-full bg-sf-olive" /> : null}
    </li>;
  }

  const allByVisits = viewedRows.length >= limit;
  const mode = !rows.length ? null : allByVisits ? "Hoy entran todos por visitas: tu orden no se ve."
    : plan.manual ? null
    : (viewedRows.length ? "Primero los más visitados. " : "") + "Después, por abecedario y del más caro al más barato. Si movés uno, el orden queda fijo.";

  const selected = panel?.kind === "item" ? byId.get(panel.id) : undefined;
  const found = plan.candidates.filter(item => plain(query).split(/\s+/).every(word => plain(item.name).includes(word)));

  return <div>
    <header className="flex flex-wrap items-center gap-2.5">
      <h1 className={adminUi.title + " mr-auto"}>Tienda online</h1>
      <button type="button" aria-haspopup="dialog" onClick={() => { setQuery(""); setPanel({ kind: "add" }); }} className={adminUi.primary}>Sumar perfume</button>
    </header>

    {notice ? <p role={notice.tone === "error" ? "alert" : "status"} className={(notice.tone === "error" ? dangerNote : successNote) + " mt-5"}>{notice.text}</p> : null}

    <section aria-labelledby="destacados-portada" className="mt-6">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="destacados-portada" className={adminUi.subtitle}>Se ven en la portada</h2>
        {plan.manual && !allByVisits && rows.length ? <p className="text-sf-muted">Orden elegido a mano. <button type="button" aria-haspopup="dialog" onClick={() => setPanel({ kind: "reset" })} className={adminUi.link}>Volver al orden automático</button></p>
          : mode ? <p className="text-sf-muted">{mode}</p> : null}
      </div>
      {inside.length ? <ol className={adminUi.list + " mt-3 border-sf-olive/45"}>{inside.map((item, index) => row(item, index + 1))}</ol>
        : <div className={adminUi.empty + " mt-3"}><p className="font-semibold text-sf-heading">No hay destacados que se puedan mostrar</p><p>La sección no aparece en la portada.</p></div>}
    </section>

    {outside.length ? <section aria-labelledby="destacados-afuera" className="mt-8">
      <h2 id="destacados-afuera" className={adminUi.subtitle}>Quedan afuera</h2>
      <ol className="mt-3 overflow-hidden rounded-[18px] border border-sf-border">{outside.map((item, index) => row(item, limit + index + 1))}</ol>
    </section> : null}

    {plan.blocked.length ? <section aria-labelledby="destacados-no" className="mt-8">
      <h2 id="destacados-no" className={adminUi.subtitle}>No se pueden mostrar</h2>
      <ul className="mt-3 overflow-hidden rounded-[18px] border border-sf-border">{plan.blocked.map(item => <li key={item.id} className={rowItem}>
        <button type="button" aria-haspopup="dialog" onClick={() => setPanel({ kind: "item", id: item.id })} className={rowClass}>
          <Thumb item={item} small />
          <span className="min-w-0 flex-1 font-medium wrap-anywhere">{item.name}</span>
          <span className={reasonTag(item.reason)}>{item.reason}</span>
        </button>
      </li>)}</ul>
    </section> : null}

    <Link href="/admin/productos?featured=true" className={adminUi.link + " mt-6"}>Ver destacados en Productos</Link>
    <p role="status" className="sr-only">{voice}</p>

    <SidePanel id="destacado-detalle" title={selected?.name ?? ""} open={Boolean(selected)} onClose={() => setPanel(null)}>
      {selected ? <ItemDetail item={selected} place={rows.indexOf(selected)} limit={limit} canEnter={viewedRows.length < limit} order={order}
        onMove={to => { focusGrip.current = null; move(selected.id, to); }}
        onFeatured={featured => run(() => setPublicationFeatured(selected.id, featured), featured ? `${selected.name} quedó destacado.` : `${selected.name} ya no está destacado.`, featured ? undefined : () => setPanel(null))}
        replacement={rows.indexOf(selected) >= 0 && rows.indexOf(selected) < limit ? rows[limit]?.name : undefined} /> : null}
    </SidePanel>

    <SidePanel id="destacado-sumar" title="Sumar perfume" open={panel?.kind === "add"} onClose={() => setPanel(null)}>
      <label className="grid gap-1.5 font-semibold">Buscar
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nombre del perfume" autoComplete="off" maxLength={100} className={adminUi.field} />
      </label>
      {found.length ? <ul className={adminUi.list + " mt-4"}>{found.slice(0, 30).map(item => <li key={item.id} className={rowItem}>
        <button type="button" onClick={() => run(() => setPublicationFeatured(item.id, true), `${item.name} sumado a destacados.`, () => setPanel(null))} className={rowClass}>
          <Thumb item={item} />
          <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{item.name}</span><span className="block text-[.9375rem] text-sf-muted tabular-nums">{price(item)}</span></span>
          {item.reason ? <span className={reasonTag(item.reason)}>{item.reason}</span> : null}
        </button>
      </li>)}</ul> : <div className={adminUi.empty + " mt-4"}><p className="font-semibold text-sf-heading">Ningún perfume para sumar</p><p>Puede que ya esté destacado.</p></div>}
      {found.length > 30 ? <p className="mt-3 text-sm text-sf-muted">Hay {found.length}: escribí parte del nombre para achicar la lista.</p> : null}
    </SidePanel>

    <SidePanel id="destacado-orden" title="¿Volver al orden automático?" open={panel?.kind === "reset"} onClose={() => setPanel(null)}
      footer={<div className="grid w-full gap-2.5 sm:flex sm:w-auto sm:justify-end">
        {/* Phone: one full-width button per line; from 640 px, side by side. */}
        <button type="button" onClick={() => setPanel(null)} className={adminUi.secondary}>Dejar mi orden</button>
        <form className="grid" action={async () => { const result = await resetFeaturedOrder(); if (result.error) setNotice({ tone: "error", text: result.error }); else setNotice({ tone: "ok", text: "Listo: volvió el orden automático." }); setPanel(null); }}>
          <PendingSubmitButton pendingLabel="Restableciendo…" className={adminUi.secondary + " text-sf-danger!"}>Volver al orden automático</PendingSubmitButton>
        </form>
      </div>}>
      <p>Se pierde el orden que elegiste. La portada queda así:</p>
      <ol className="mt-3 list-decimal pl-6 leading-loose">{plan.automatic.map(name => <li key={name}>{name}</li>)}</ol>
    </SidePanel>
  </div>;
}

function ItemDetail({ item, place, limit, canEnter, order, replacement, onMove, onFeatured }: {
  item: FeaturedItem; place: number; limit: number; canEnter: boolean; order: string[]; replacement?: string;
  onMove: (to: number) => void; onFeatured: (featured: boolean) => void;
}) {
  const at = order.indexOf(item.id);
  const where = item.reason ? `No se ve: ${item.reason.toLowerCase()}` : place < limit ? `Lugar ${place + 1}` : `Queda afuera (lugar ${place + 1})`;
  return <>
    <Facts rows={[["Portada", where], ["Contado", <span key="p" className="tabular-nums">{price(item)}</span>], ["Stock", <span key="s" className="tabular-nums">{item.stock}</span>]]} />
    {item.reason ? <p className="mt-4 text-sf-muted">{HINT[item.reason]}</p>
      : item.viewed ? <p className="mt-4 text-sf-muted">Entra solo por estar entre los más visitados de los últimos 30 días.</p>
      : at >= 0 ? <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {place >= limit && canEnter ? <button type="button" onClick={() => onMove(at - (place - (limit - 1)))} className={adminUi.secondary}>Poner en la portada</button> : null}
        <button type="button" disabled={at === 0} onClick={() => onMove(at - 1)} className={adminUi.secondary}>Subir</button>
        <button type="button" disabled={at === order.length - 1} onClick={() => onMove(at + 1)} className={adminUi.secondary}>Bajar</button>
      </div> : null}
    <div className="mt-6 grid justify-items-start">
      <Link href={item.href} className={adminUi.link}>Abrir la ficha</Link>
      {item.featured ? <>
        <button type="button" onClick={() => onFeatured(false)} className={adminUi.link + " text-sf-danger! decoration-sf-danger/30!"}>Sacar de destacados</button>
        {item.viewed ? <span className="text-sm text-sf-muted">Sigue en la portada mientras sea de los más visitados.</span>
          : replacement && !item.reason ? <span className="text-sm text-sf-muted">En la portada entra {replacement}.</span> : null}
      </> : <>
        <button type="button" onClick={() => onFeatured(true)} className={adminUi.link}>Destacarlo también</button>
        <span className="text-sm text-sf-muted">Así queda en la lista cuando baje en visitas.</span>
      </>}
    </div>
  </>;
}
