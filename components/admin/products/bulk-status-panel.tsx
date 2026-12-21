"use client";

import { useState, useTransition } from "react";
import { applyBulkStatus, previewBulkStatus, type BulkPreview } from "@/app/admin/productos/masivo/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { BULK_STATUS_LIMIT, COMBO_SKIP_REASON } from "@/lib/admin/bulk-status";
import type { ProductRow } from "@/lib/admin/product-list";

const TARGETS = [
  ["active", "Activo", "Vuelven a la web y a la venta, si cumplen lo demás."],
  ["draft", "Borrador", "Dejan de verse en la web y no se pueden vender."],
  ["archived", "Archivado", "Salen de la lista, de la web y de la venta."],
] as const;
const FORM_ID = "estado-en-lote";
const item = "flex min-h-14 items-center gap-3 border-b border-sf-border/70 py-2";

/** «Cambiar estado» of the chosen products: nothing changes until «Confirmar N cambios», and a preview comes first. */
export function BulkStatusPanel({ rows, returnQuery, onClose }: { rows: ProductRow[]; returnQuery: string; onClose: () => void }) {
  const [target, setTarget] = useState<string | null>(null);
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [loading, startLoading] = useTransition();
  const [sending, setSending] = useState(false);
  const combos = rows.filter(row => row.combo);
  const ids = rows.filter(row => !row.combo).map(row => row.id);
  const label = TARGETS.find(([value]) => value === target)?.[1] ?? "";

  function choose(value: string) {
    setTarget(value);
    setPreview(null);
    setLeft(new Set());
    if (!ids.length) return;
    startLoading(async () => {
      try { setPreview(await previewBulkStatus(ids, value)); }
      catch { setPreview({ error: "No pudimos leer los productos. No se cambió nada." }); }
    });
  }

  const plan = preview && "plan" in preview ? preview.plan : null;
  const confirmed = plan ? plan.change.filter(row => !left.has(row.id)) : [];
  const skipped = [...(plan?.skip ?? []).map(({ row, reason }) => ({ id: row.id, name: row.name, reason })), ...(target ? combos.map(row => ({ id: row.id, name: row.name, reason: COMBO_SKIP_REASON })) : [])];
  const footer = plan && !plan.tooMany && plan.change.length ? <button type="submit" form={FORM_ID} disabled={!confirmed.length || sending} className={adminUi.primary}>
    {sending ? "Cambiando…" : `Confirmar ${confirmed.length} ${confirmed.length === 1 ? "cambio" : "cambios"}`}
  </button> : null;

  return <SidePanel id="estado-panel" open onClose={onClose} title={`Pasar ${rows.length} ${rows.length === 1 ? "producto" : "productos"} a`} footer={footer}>
    <div className="flex flex-wrap gap-2">{TARGETS.map(([value, text]) => <button key={value} type="button" aria-pressed={target === value} onClick={() => choose(value)} className={adminUi.chip}>{text}</button>)}</div>
    <p className="mt-2 min-h-6 text-sf-muted">{TARGETS.find(([value]) => value === target)?.[2] ?? "Elegí el estado. Nada cambia hasta que confirmes."}</p>

    <div aria-live="polite" aria-busy={loading}>
      {loading ? <p className="mt-6 text-sf-muted">Preparando la vista previa…</p> : null}
      {preview && "error" in preview ? <p role="alert" className="mt-6 rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger">{preview.error}</p> : null}
      {plan && target ? <form id={FORM_ID} action={applyBulkStatus} onSubmit={() => setSending(true)} className="mt-6">
        <input type="hidden" name="target" value={target} />
        <input type="hidden" name="returnQuery" value={returnQuery} />
        <h3 className="text-lg font-semibold">Se van a cambiar a {label}: {plan.change.length}</h3>
        {plan.tooMany ? <p role="alert" className="mt-2 font-medium text-sf-danger">{`Son más de ${BULK_STATUS_LIMIT}. Elegí menos productos; no se cambia una parte sola.`}</p>
          : plan.change.length ? <ul className="mt-2">{plan.change.map(row => <li key={row.id}><label className={item}>
            <input type="checkbox" name="productId" value={row.id} checked={!left.has(row.id)} className="size-6 shrink-0 accent-sf-olive"
              onChange={event => setLeft(current => { const next = new Set(current); if (event.target.checked) next.delete(row.id); else next.add(row.id); return next; })} />
            <span className="min-w-0"><span className="block font-semibold wrap-anywhere">{row.name}</span><span className="block text-sm text-sf-muted">{row.sku || "Sin código"}, hoy {TARGETS.find(([value]) => value === row.status)?.[1].toLowerCase() ?? row.status}</span></span>
          </label></li>)}</ul>
          : <p className="mt-2 text-sf-muted">Ninguno necesita el cambio.</p>}
      </form> : null}
      {target && !loading && (plan || !ids.length) && skipped.length ? <section className="mt-6">
        <h3 className="text-lg font-semibold">No se cambian: {skipped.length}</h3>
        <ul className="mt-2">{skipped.map(row => <li key={row.id} className="border-b border-sf-border/70 py-2.5"><span className="block font-semibold wrap-anywhere">{row.name}</span><span className="block text-sm text-sf-muted">{row.reason}</span></li>)}</ul>
      </section> : null}
    </div>
  </SidePanel>;
}
