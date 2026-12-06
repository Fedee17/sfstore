"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { loginAdmin } from "@/app/admin/login/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";

type AdminTurnstile = {
  render: (element: HTMLElement, options: {
    sitekey: string;
    action: string;
    "response-field": boolean;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
    "timeout-callback": () => void;
  }) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
function getTurnstile() {
  return (window as unknown as { turnstile?: AdminTurnstile }).turnstile;
}

export function AdminLoginForm({ siteKey }: { siteKey: string }) {
  const element = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const clearToken = (reason: string) => { setToken(""); setMessage(reason); };
  const renew = () => {
    clearToken("");
    if (widget.current !== null) getTurnstile()?.reset(widget.current);
  };
  useEffect(() => () => {
    if (widget.current !== null) getTurnstile()?.remove(widget.current);
    widget.current = null;
  }, []);
  async function submit(formData: FormData) {
    try { await loginAdmin(formData); }
    finally { renew(); }
  }
  return (
    <form action={submit} className="mt-6 grid gap-4">
      <label className="grid min-w-0 gap-2 text-sm font-semibold">
        <span>Email</span>
        <input name="email" type="email" required autoComplete="email" className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none transition focus:border-sf-olive" />
      </label>
      <label className="grid min-w-0 gap-2 text-sm font-semibold">
        <span>Contraseña</span>
        <input name="password" type="password" required autoComplete="current-password" className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none transition focus:border-sf-olive" />
      </label>
      <input type="hidden" name="captchaToken" value={token} />
      {siteKey ? (
        <>
          <div ref={element} aria-label="Verificación de acceso administrativo" />
          <Script id="admin-turnstile" src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive"
            onError={() => clearToken("No se pudo cargar la verificación. Revisá la conexión y recargá la página.")}
            onReady={() => {
              const turnstile = getTurnstile();
              if (!element.current || !turnstile || widget.current !== null) return;
              widget.current = turnstile.render(element.current, {
                sitekey: siteKey, action: "admin-login", "response-field": false,
                callback: (value) => { setToken(value); setMessage(""); },
                "expired-callback": () => clearToken("La verificación venció. Renovala para ingresar."),
                "error-callback": () => clearToken("La verificación falló. Reintentá antes de ingresar."),
                "timeout-callback": () => clearToken("La verificación agotó el tiempo. Renovala para ingresar."),
              });
            }} />
          <button type="button" onClick={renew} className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-sf-olive hover:underline">Renovar verificación</button>
        </>
      ) : <p role="alert" className="text-sm text-sf-danger">La verificación de acceso no está configurada. Contactá al administrador.</p>}
      {message ? <p role="alert" aria-live="polite" className="text-sm text-sf-danger">{message}</p> : null}
      <PendingSubmitButton disabled={!siteKey || !token} pendingLabel="Ingresando..." className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60">Entrar</PendingSubmitButton>
    </form>
  );
}
