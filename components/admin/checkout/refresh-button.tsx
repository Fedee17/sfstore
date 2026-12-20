"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { adminUi } from "@/components/admin/admin-ui";

export function CheckoutRefreshButton({ label = "Actualizar" }: { label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <button type="button" className={adminUi.link} disabled={pending} onClick={() => startTransition(() => router.refresh())}>{pending ? "Actualizando..." : label}</button>;
}
