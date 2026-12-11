"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect, useState} from "react";
import {logoutAdmin} from "@/app/admin/login/actions";
import {PendingSubmitButton} from "@/components/admin/pending-submit-button";
import {GlobalSearchShortcut} from "@/components/admin/global-search-shortcut";
import {AdminBrandMark} from "@/components/admin/admin-brand-mark";
import {AdminIcon, type AdminIconName} from "@/components/admin/admin-icons";

const groups=[
  {label:"Vender",links:[["/admin/ventas","Ventas"],["/admin/checkout","Pedidos de la web"],["/admin/pedidos","Encargos y entregas"]]},
  {label:"Catálogo",links:[["/admin/productos","Productos"],["/admin/productos/familias","Familias y variantes"],["/admin/productos/componentes","Cargadores"],["/admin/productos/precios","Ajustar precios"],["/admin/productos/dolar","Precios en dólares"],["/admin/productos/masivo","Cambiar estado en lote"]]},
  {label:"Stock y compras",links:[["/admin/consulta","Consulta rápida"],["/admin/inventario","Disponibilidad y reposición"],["/admin/inventario?view=movements","Movimientos"],["/admin/compras","Compras"],["/admin/proveedores","Proveedores"]]},
  {label:"Tienda",links:[["/admin/configuracion/banners","Banners de portada"],["/admin/configuracion/destacados","Destacados de portada"],["/admin/configuracion","Datos de la tienda"]]},
  {label:"Informes",links:[["/admin/analytics","Resumen mensual"],["/admin/analytics#ultimos-dias","Rotación y horarios"],["/admin/analytics/comportamiento","Comportamiento de clientes"]]},
];
const icons:Record<string,AdminIconName>={"Vender":"receipt","Catálogo":"package","Stock y compras":"box","Tienda":"store","Informes":"chart"};
const item="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-sf-muted transition-colors hover:bg-sf-olive-soft/60 hover:text-sf-heading focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive";
const current=" bg-sf-olive-soft font-semibold text-sf-deep";

/** Admin chrome (owner approval 05/12/2026): side menu on desktop, a menu button on the phone, and a top bar with search and «Nueva venta». */
export function AdminNav(){
  const pathname=usePathname();
  const [open,setOpen]=useState(false);
  useEffect(()=>setOpen(false),[pathname]);
  useEffect(()=>{
    if(!open)return;
    const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")setOpen(false);};
    window.addEventListener("keydown",onKey);
    return ()=>window.removeEventListener("keydown",onKey);
  },[open]);
  function active(href:string){
    if(href.includes("?")||href.includes("#"))return false;
    const matches=groups.flatMap(group=>group.links).map(([path])=>path).filter(path=>!/[?#]/.test(path)&&(pathname===path||pathname?.startsWith(path+"/")));
    return href===matches.sort((a,b)=>b.length-a.length)[0];
  }
  return <>
    <aside data-admin-sidebar className={(open?"fixed inset-0 z-50 flex bg-sf-heading/30":"hidden")+" lg:fixed lg:inset-y-0 lg:right-auto lg:left-0 lg:z-40 lg:flex lg:bg-transparent"} onClick={event=>{if(event.target===event.currentTarget)setOpen(false);}}>
      <div className="flex h-full w-72 max-w-[85vw] flex-col gap-5 overflow-y-auto border-r border-sf-border bg-sf-surface px-3 py-5 lg:w-60">
        <div className="flex items-center justify-between gap-2 px-2">
          <Link href="/admin" className="flex items-center gap-2.5 font-semibold tracking-tight text-sf-heading"><AdminBrandMark/>SFSTORE</Link>
          <button type="button" aria-label="Cerrar menú" onClick={()=>setOpen(false)} className="grid size-10 place-items-center rounded-xl text-sf-muted hover:bg-sf-olive-soft/60 lg:hidden"><AdminIcon name="close"/></button>
        </div>
        <nav aria-label="Administración" className="grid gap-1">
          <Link href="/admin" aria-current={pathname==="/admin"?"page":undefined} className={item+(pathname==="/admin"?current:"")}><AdminIcon name="home"/>Inicio</Link>
          {groups.map(group=>{
            const here=group.links.some(([href])=>active(href));
            return <details key={group.label} open={here||undefined} className="group">
              <summary className={item+" cursor-pointer list-none [&::-webkit-details-marker]:hidden"+(here?" text-sf-heading":"")}><AdminIcon name={icons[group.label]}/><span className="flex-1">{group.label}</span><AdminIcon name="chevron" className="size-4 transition-transform group-open:rotate-180"/></summary>
              <div className="mt-1 mb-1 ml-5 grid gap-0.5 border-l border-sf-border pl-2.5">
                {group.links.map(([href,label])=><Link key={href} href={href} aria-current={active(href)?"page":undefined} className={item+" min-h-9"+(active(href)?current:"")}>{label}</Link>)}
              </div>
            </details>;
          })}
        </nav>
        <form action={logoutAdmin} className="mt-auto border-t border-sf-border pt-3"><PendingSubmitButton pendingLabel="Cerrando..." className={item}><AdminIcon name="logout"/>Cerrar sesión</PendingSubmitButton></form>
      </div>
    </aside>
    <header className="sticky top-0 z-30 border-b border-sf-border/70 bg-sf-canvas/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-8">
        <button type="button" aria-label="Abrir menú" aria-expanded={open} onClick={()=>setOpen(true)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-sf-border bg-sf-surface text-sf-heading lg:hidden"><AdminIcon name="menu"/></button>
        <GlobalSearchShortcut/>
        <Link href="/admin/ventas/nueva" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-sf-olive px-4 text-sm font-semibold text-sf-surface transition-colors hover:bg-sf-olive-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"><AdminIcon name="plus" className="size-4"/>Nueva venta</Link>
      </div>
    </header>
  </>;
}
