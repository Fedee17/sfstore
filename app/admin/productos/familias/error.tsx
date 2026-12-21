"use client";
import { adminUi } from "@/components/admin/admin-ui";
export default function FamilyError({reset}:{reset:()=>void}) {return <section className={adminUi.screen}><div role="alert" className="grid justify-items-start gap-3 rounded-2xl bg-sf-danger-soft px-4 py-4 font-medium text-sf-danger"><h1 className="text-xl font-semibold">No se pudieron cargar las familias</h1><p>No se muestran datos de respaldo. Verificá la conexión.</p><button type="button" onClick={reset} className={adminUi.secondary}>Reintentar lectura</button></div></section>;}
