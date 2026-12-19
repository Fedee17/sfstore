"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Reads the current screen again without losing what is typed in it. */
export function RetryButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className={"min-h-11 shrink-0 font-semibold underline underline-offset-4 disabled:opacity-60 " + className}>{pending ? "Reintentando…" : "Reintentar"}</button>;
}
