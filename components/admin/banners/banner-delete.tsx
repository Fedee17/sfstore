"use client";

import { useState } from "react";
import { deleteHomeBanner } from "@/app/admin/configuracion/banners/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";

/** «Borrar» asks right there, says the photos go too and, if it is the only banner showing, that the front stays empty. */
export function BannerDelete({ id, title, lastVisible }: { id: string; title: string; lastVisible: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className={adminUi.link + " ml-auto px-1.5 text-sf-danger! decoration-sf-danger/30!"}>Borrar</button>;
  return <form action={deleteHomeBanner} role="alert" className={dangerNote + " w-full"}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="confirm" value="on" />
    <p>¿Borrar el banner «{title}» y sus fotos? No se puede deshacer.{lastVisible ? " La portada queda sin banner." : ""}</p>
    <div className="mt-3 flex flex-wrap gap-2.5">
      <button type="button" ref={button => button?.focus()} onClick={() => setAsking(false)} className={adminUi.secondary}>No borrar</button>
      <PendingSubmitButton pendingLabel="Borrando…" className={adminUi.secondary + " text-sf-danger!"}>Sí, borrar</PendingSubmitButton>
    </div>
  </form>;
}
