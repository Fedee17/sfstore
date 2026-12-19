"use client";

import { useState } from "react";

type Copied = { id: string; text: string; ok: boolean };
export type Copy = { copied: Copied | null; copy: (id: string, text: string) => Promise<void>; clear: () => void };

/** Copies a text and remembers it, so the screen shows exactly what went to the customer. */
export function useCopy(): Copy {
  const [copied, setCopied] = useState<Copied | null>(null);
  return {
    copied,
    clear: () => setCopied(null),
    async copy(id, text) {
      let ok = true;
      try { await navigator.clipboard.writeText(text); } catch { ok = false; }
      setCopied({ id, text, ok });
    },
  };
}

/** The message as it was copied. If the browser refused, it can be selected with one press. */
export function CopiedText({ id, copied }: { id: string; copied: Copied | null }) {
  if (copied?.id !== id) return null;
  return <div role="status" className="my-3.5 max-w-[440px] rounded-2xl rounded-tl-[4px] bg-sf-olive-soft px-4 py-3 text-sf-deep">
    <p className="text-sm font-semibold">{copied.ok ? "Copiado" : "No se pudo copiar solo. Mantené apretado el texto:"}</p>
    <p className="mt-1 wrap-anywhere whitespace-pre-line select-all">{copied.text}</p>
  </div>;
}
