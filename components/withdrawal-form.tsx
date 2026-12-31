"use client";

import { useState, type FormEvent } from "react";
import { buildWithdrawalMessage, createWithdrawalCode, validateWithdrawalRequest, type WithdrawalRequest } from "@/lib/legal/consumer";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

const field = "mt-1 w-full rounded-xl border border-[#e2d6c6] bg-white px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#637134]";
const empty: WithdrawalRequest = { name: "", order: "", product: "", comment: "" };

/** Gives the identification code on screen at once and sends the request, with the code, by WhatsApp. */
export function WithdrawalForm() {
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ code: string; href: string } | null>(null);
  const update = (key: keyof WithdrawalRequest) => (event: { target: { value: string } }) => setForm(current => ({ ...current, [key]: event.target.value }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateWithdrawalRequest(form);
    if (!result.ok) { setError(result.error); return; }
    setError("");
    const code = createWithdrawalCode(new Date(), crypto.getRandomValues(new Uint8Array(6)));
    const href = buildWhatsAppUrl(buildWithdrawalMessage(code, result.value));
    setSent({ code, href });
    window.open(href, "_blank", "noopener,noreferrer");
  }

  if (sent) return <div role="status" className="mt-6 rounded-2xl border border-[#637134]/40 bg-white p-5">
    <p className="font-semibold">Tu código de arrepentimiento es</p>
    <p className="mt-2 select-all text-2xl font-semibold tracking-wider">{sent.code}</p>
    <p className="mt-3 text-sm leading-6">Guardalo: identifica tu solicitud. Se abrió WhatsApp con el mensaje y el código ya escritos; <strong>enviá ese mensaje</strong> para que la solicitud nos llegue. Si no se abrió, usá el botón.</p>
    <a href={sent.href} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#444f25] px-5 font-semibold text-white hover:bg-[#303919]">Abrir WhatsApp con mi solicitud<span className="sr-only"> (pestaña nueva)</span></a>
  </div>;

  return <form onSubmit={submit} noValidate className="mt-6 grid gap-4">
    <label className="text-sm font-semibold">Nombre y apellido
      <input className={field} value={form.name} onChange={update("name")} autoComplete="name" required maxLength={120} aria-invalid={error ? true : undefined} aria-describedby={error ? "withdrawal-error" : undefined} />
    </label>
    <label className="text-sm font-semibold">Número de pedido <span className="font-normal text-[#685748]">(si lo tenés)</span>
      <input className={field} value={form.order} onChange={update("order")} maxLength={40} />
    </label>
    <label className="text-sm font-semibold">Producto <span className="font-normal text-[#685748]">(opcional)</span>
      <input className={field} value={form.product} onChange={update("product")} maxLength={200} />
    </label>
    <label className="text-sm font-semibold">Comentario <span className="font-normal text-[#685748]">(opcional)</span>
      <textarea className={field} value={form.comment} onChange={update("comment")} rows={3} maxLength={500} />
    </label>
    {error ? <p id="withdrawal-error" role="alert" className="text-sm font-semibold text-[#9a3324]">{error}</p> : null}
    <p className="text-sm leading-6 text-[#685748]">Se abre WhatsApp con tu solicitud ya escrita: enviá ese mensaje para que nos llegue.</p>
    <button type="submit" className="inline-flex min-h-12 w-fit items-center rounded-full bg-[#444f25] px-6 font-semibold text-white hover:bg-[#303919] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#637134]">Pedir el arrepentimiento</button>
  </form>;
}
