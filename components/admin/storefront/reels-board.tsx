"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { connectInstagramAccount, disconnectInstagramAccount, saveReel, type ReelsActionResult } from "@/app/admin/configuracion/reels/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerButton, dangerNote, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { successNote } from "@/components/admin/prices/price-parts";
import { plain, price, Thumb } from "@/components/admin/storefront/featured-board";
import type { FeaturedItem } from "@/lib/admin/home-featured-view";
import { countLabel } from "@/lib/admin/price-groups";
import type { InstagramReel } from "@/lib/instagram/api";
import { HOME_REELS_LIMIT, isPlayable, REEL_PRODUCTS_MAX, type ReelChoice } from "@/lib/instagram/home-reels";
import type { InstagramAdminView } from "@/services/instagram";

type Notice = { tone: "ok" | "error"; text: string } | null;
const day = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short" });
const quietTag = adminUi.tag + " bg-sf-bronze-soft text-sf-heading";

function Cover({ reel }: { reel: InstagramReel }) {
  return <span className="block h-[70px] w-[46px] shrink-0 overflow-hidden rounded-[10px] border border-sf-border bg-sf-bronze-soft">{reel.cover ? <img src={reel.cover} alt="" loading="lazy" className="size-full object-cover" /> : null}</span>;
}

function ConnectForm({ account, onDone }: { account: string; onDone: (notice: Notice) => void }) {
  const [error, setError] = useState("");
  return <form className="grid gap-4" action={async form => {
    const result = await connectInstagramAccount(form);
    setError(result.error ?? "");
    if (!result.error) onDone({ tone: "ok", text: `Listo: @${account} quedó conectada.` });
  }}>
    <label className="grid gap-1.5 font-semibold">Token de Instagram
      <input type="password" name="token" required autoComplete="off" spellCheck={false} maxLength={4000} aria-invalid={Boolean(error)} aria-describedby={error ? "token-error" : undefined} className={adminUi.field} />
    </label>
    {error ? <p id="token-error" role="alert" className={dangerNote}>{error}</p> : null}
    <PendingSubmitButton pendingLabel="Conectando…" className={adminUi.primary + " justify-self-start"}>Conectar</PendingSubmitButton>
  </form>;
}

/** «Reels de Instagram» (owner request 25/12/2026): the reels come in on their own; here only their products are set. */
export function ReelsBoard({ view, catalog, account }: { view: InstagramAdminView; catalog: FeaturedItem[]; account: string }) {
  const [choices, setChoices] = useOptimistic(view.status === "connected" ? view.choices : [], (current: ReelChoice[], next: ReelChoice) => [next, ...current.filter(choice => choice.media_id !== next.media_id)]);
  const [saving, startTransition] = useTransition();
  const [notice, setNotice] = useState<Notice>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [accountOpen, setAccountPanel] = useState(false);
  const [query, setQuery] = useState("");
  const close = () => { setSelectedId(null); setAccountPanel(false); };
  const connected = (next: Notice) => { setNotice(next); close(); };

  const reels = view.status === "connected" ? view.reels : [];
  const byId = new Map(catalog.map(item => [item.id, item]));
  const choiceOf = (id: string): ReelChoice => choices.find(choice => choice.media_id === id) ?? { media_id: id, product_ids: [], hidden: false };
  const playable = reels.filter(isPlayable);
  const visible = playable.filter(reel => !choiceOf(reel.id).hidden);
  const groups = [
    { id: "portada", title: "Se ven en la portada", reels: visible.slice(0, HOME_REELS_LIMIT) },
    { id: "afuera", title: "Quedan afuera", reels: visible.slice(HOME_REELS_LIMIT) },
    { id: "ocultos", title: "Ocultos", reels: playable.filter(reel => choiceOf(reel.id).hidden) },
    // Music under licence: Instagram keeps the file, so there is nothing to set here.
    { id: "instagram", title: "Sólo se ven en Instagram", reels: reels.filter(reel => !isPlayable(reel)) },
  ].filter(group => group.reels.length);

  function save(next: ReelChoice) {
    startTransition(async () => {
      setChoices(next);
      const result: ReelsActionResult = await saveReel(next.media_id, next.product_ids, next.hidden);
      setNotice(result.error ? { tone: "error", text: result.error } : null);
    });
  }

  const selected = reels.find(reel => reel.id === selectedId);
  const choice = selected ? choiceOf(selected.id) : null;
  // A product that is no longer published leaves the list the next time the reel is saved.
  const chosen = choice ? choice.product_ids.flatMap(id => byId.get(id) ?? []) : [];
  const full = chosen.length >= REEL_PRODUCTS_MAX;
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = words.length ? catalog.filter(item => !chosen.includes(item) && words.every(word => plain(item.name).includes(word))) : [];
  const setProducts = (items: FeaturedItem[]) => { if (choice) save({ ...choice, product_ids: items.map(item => item.id) }); };

  return <div>
    {notice && !selected ? <p role={notice.tone === "error" ? "alert" : "status"} className={(notice.tone === "error" ? dangerNote : successNote) + " mt-5"}>{notice.text}</p> : null}

    {view.status === "disconnected" ? <section aria-labelledby="reels-conectar" className={adminUi.list + " mt-6 max-w-xl p-5"}>
      <h2 id="reels-conectar" className={adminUi.subtitle}>Conectar @{account}</h2>
      <p className="mt-1 mb-4 text-sf-muted">Pegá el token que generaste en Meta. Se hace una sola vez.</p>
      <ConnectForm account={account} onDone={connected} />
    </section> : <div className="mt-6 flex min-h-11 flex-wrap items-center justify-between gap-x-4">
      <p className="text-sf-muted">Conectada: <strong className="font-semibold text-sf-heading">@{view.username}</strong></p>
      <button type="button" aria-haspopup="dialog" onClick={() => setAccountPanel(true)} className={adminUi.link}>Cambiar conexión</button>
    </div>}

    {view.status === "failed" ? <p role="alert" className={dangerNote + " mt-3"}>{view.reconnect
      ? "Instagram dejó de aceptar la conexión y la portada no muestra reels. Generá un token nuevo y pegalo en «Cambiar conexión»."
      : "Instagram no respondió. Probá de nuevo en unos minutos."}</p> : null}

    {groups.map(group => <section key={group.id} aria-labelledby={`reels-${group.id}`} className="mt-6">
      <h2 id={`reels-${group.id}`} className={adminUi.subtitle}>{group.title}</h2>
      {group.id === "instagram" ? <p className="mt-1 text-sf-muted">Instagram no entrega el video, casi siempre por la música.</p> : null}
      <ul className={adminUi.list + " mt-3"}>{group.reels.map(reel => {
        const count = choiceOf(reel.id).product_ids.filter(id => byId.has(id)).length;
        const about = <>
          <Cover reel={reel} />
          <span className="min-w-0 flex-1">
            <span className="block leading-snug font-semibold wrap-anywhere">{reel.title}</span>
            <span className="block text-[.9375rem] text-sf-muted">{day.format(new Date(reel.publishedAt))}</span>
          </span>
        </>;
        return <li key={reel.id} className={rowItem}>
          {group.id === "instagram" ? <Link href={reel.permalink} prefetch={false} target="_blank" rel="noopener noreferrer" className={rowClass}>{about}<span className="sr-only"> (se abre en una pestaña nueva)</span></Link> : <button type="button" aria-haspopup="dialog" onClick={() => { setQuery(""); setNotice(null); setSelectedId(reel.id); }} className={rowClass}>
            {about}
            <span className={count ? adminUi.tag + " bg-sf-olive-soft text-sf-deep" : quietTag}>{count ? countLabel(count, "producto", "productos") : "Sin productos"}</span>
          </button>}
        </li>;
      })}</ul>
    </section>)}
    {view.status === "connected" && !reels.length ? <div className={adminUi.empty + " mt-3"}><p className="font-semibold text-sf-heading">La cuenta no tiene reels</p><p>Cuando subas uno, aparece acá y en la portada.</p></div> : null}

    <SidePanel id="reel-detalle" title={selected?.title ?? ""} subtitle={selected ? <Link href={selected.permalink} prefetch={false} target="_blank" rel="noopener noreferrer" className={adminUi.link}>Ver en Instagram<span className="sr-only"> (se abre en una pestaña nueva)</span></Link> : null} open={Boolean(selected)} onClose={() => setSelectedId(null)}
      footer={choice ? <button type="button" disabled={saving} onClick={() => save({ ...choice, hidden: !choice.hidden })} className={adminUi.secondary}>{choice.hidden ? "Mostrar en la portada" : "Ocultar de la portada"}</button> : null}>
      {selected && choice ? <>
        {notice ? <p role="alert" className={dangerNote + " mb-4"}>{notice.text}</p> : null}
        <h3 className="font-semibold">Productos del video</h3>
        {chosen.length ? <ul className={adminUi.list + " mt-2"}>{chosen.map(item => <li key={item.id} className={rowItem + " flex items-center gap-3 px-3.5 py-2.5"}>
          <Thumb item={item} />
          <span className="min-w-0 flex-1"><span className="block leading-snug font-semibold wrap-anywhere">{item.name}</span><span className="block text-[.9375rem] text-sf-muted tabular-nums">{price(item)}{item.stock > 0 ? "" : ", agotado"}</span></span>
          <button type="button" disabled={saving} onClick={() => setProducts(chosen.filter(other => other.id !== item.id))} className={adminUi.link + " text-sf-danger! decoration-sf-danger/30!"}>Sacar<span className="sr-only"> {item.name}</span></button>
        </li>)}</ul> : <p className="mt-1 text-sf-muted">Todavía no marcaste ninguno.</p>}
        {full ? <p className="mt-4 text-sf-muted">Hasta {REEL_PRODUCTS_MAX} productos por reel.</p> : <>
          <label className="mt-5 grid gap-1.5 font-semibold">Sumar producto
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nombre del producto" autoComplete="off" maxLength={100} className={adminUi.field} />
          </label>
          {found.length ? <ul className={adminUi.list + " mt-3"}>{found.slice(0, 12).map(item => <li key={item.id} className={rowItem}>
            <button type="button" disabled={saving} onClick={() => { setProducts([...chosen, item]); setQuery(""); }} className={rowClass}>
              <Thumb item={item} />
              <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{item.name}</span><span className="block text-[.9375rem] text-sf-muted tabular-nums">{price(item)}</span></span>
              {item.stock > 0 ? null : <span className={quietTag}>Agotado</span>}
            </button>
          </li>)}</ul> : words.length ? <p className="mt-3 text-sf-muted">No hay ningún producto con ese nombre.</p> : null}
        </>}
      </> : null}
    </SidePanel>

    <SidePanel id="reels-cuenta" title="Conexión con Instagram" open={accountOpen} onClose={() => setAccountPanel(false)}>
      <ConnectForm account={account} onDone={connected} />
      <form className="mt-8 border-t border-sf-border pt-5" action={async () => {
        const result = await disconnectInstagramAccount();
        connected(result.error ? { tone: "error", text: result.error } : { tone: "ok", text: "Cuenta desconectada. La sección ya no sale en la portada." });
      }}>
        <PendingSubmitButton pendingLabel="Desconectando…" className={dangerButton}>Desconectar la cuenta</PendingSubmitButton>
        <p className="mt-2 text-sm text-sf-muted">Los productos marcados quedan guardados.</p>
      </form>
    </SidePanel>
  </div>;
}
