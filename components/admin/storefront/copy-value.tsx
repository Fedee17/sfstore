"use client";

import { useState } from "react";
import { adminUi } from "@/components/admin/admin-ui";

/** Copies one store detail, to paste it in a chat or a post. */
export function CopyValue({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<"idle" | "done" | "error">("idle");
  return <button type="button" aria-label={`Copiar ${label}`} onClick={async () => {
    try { await navigator.clipboard.writeText(value); setState("done"); } catch { setState("error"); }
    setTimeout(() => setState("idle"), 2000);
  }} className={adminUi.link + " shrink-0 px-3.5 no-underline sm:px-4"}>
    <span aria-live="polite">{state === "done" ? "Copiado" : state === "error" ? "No se pudo copiar" : "Copiar"}</span>
  </button>;
}
