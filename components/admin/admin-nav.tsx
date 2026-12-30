"use client";

import Link from "next/link";
import {usePathname, useSearchParams} from "next/navigation";
import {Suspense, useEffect, useState} from "react";
import {logoutAdmin} from "@/app/admin/login/actions";
import {PendingSubmitButton} from "@/components/admin/pending-submit-button";
import {GlobalSearchShortcut, openAdminSearch} from "@/components/admin/global-search-shortcut";
import {AdminBrandMark} from "@/components/admin/admin-brand-mark";
import {AdminIcon, type AdminIconName} from "@/components/admin/admin-icons";

/** One entry per task; the screens of the same task are its tabs. */
const sections=[
  {label:"Inicio",links:[["/admin","Inicio"]]},
  {label:"Responder a un cliente",links:[["/admin/consulta","Responder a un cliente"]]},
  {label:"Ventas",links:[["/admin/ventas","Ventas"]]},
  {label:"Pedidos",links:[["/admin/checkout","De la web"],["/admin/pedidos","Encargos"]]},
  {label:"Turnos",links:[["/admin/turnos","Turnos"]]},
  {label:"Productos",links:[["/admin/productos","Productos"],["/admin/productos/familias","Familias"],["/admin/productos/componentes","Cargadores"],["/admin/productos/precios","Precios"]]},
  {label:"Stock",links:[["/admin/inventario","Reponer"],["/admin/inventario?view=movements","Movimientos"]]},
  {label:"Compras",links:[["/admin/compras","Compras"],["/admin/proveedores","Proveedores"]]},
  {label:"Tienda online",links:[["/admin/configuracion/banners","Banners de portada"],["/admin/configuracion/destacados","Destacados de portada"],["/admin/configuracion/reels","Reels de Instagram"],["/admin/configuracion","Datos de la tienda"]]},
  {label:"Informes",links:[["/admin/analytics","Resumen del mes"],["/admin/analytics/rotacion","Rotación y horarios"],["/admin/analytics/comportamiento","Comportamiento de clientes"]]},
];
const icons:Record<string,AdminIconName>={"Inicio":"home","Responder a un cliente":"chat","Ventas":"receipt","Pedidos":"package","Turnos":"calendar","Productos":"bottle","Stock":"warehouse","Compras":"truck","Tienda online":"store","Informes":"chart"};
/** Sections that open a new block in the menu. */
const blockStart=new Set(["Ventas","Productos","Tienda online"]);
const paths=sections.flatMap(section=>section.links).map(([href])=>href).filter(href=>!/[?#]/.test(href));

/** The menu destination a screen belongs to: the longest one that contains it. */
function destination(pathname:string|null){
  return paths.filter(path=>pathname===path||path!=="/admin"&&pathname?.startsWith(path+"/")).sort((a,b)=>b.length-a.length)[0];
}

const onMenu="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-sand";
const item="flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-[.9375rem] font-semibold tracking-[-.01em] transition-colors "+onMenu;
const idle=item+" text-sf-on-menu hover:bg-sf-surface/10 hover:text-sf-surface";
const quick="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[.9375rem] font-semibold transition-colors "+onMenu;
const topButton="grid size-11 shrink-0 place-items-center rounded-xl border border-sf-border bg-sf-surface text-sf-heading focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive";

/** Tabs of the current section. Only on its own screens: a product or an order keeps its «Volver». */
// Screens that belong to another tab: «En dólares» is part of Precios.
const tabAliases:Record<string,string>={"/admin/productos/dolar":"/admin/productos/precios"};
// On a phone (below 640 px) the long tabs show their first words, so every tab of the bar reads whole at 375 px.
const phoneTabs:Record<string,string>={
  "/admin/configuracion/banners":"Banners","/admin/configuracion/destacados":"Destacados","/admin/configuracion/reels":"Reels","/admin/configuracion":"Datos",
  "/admin/analytics":"Resumen","/admin/analytics/rotacion":"Rotación","/admin/analytics/comportamiento":"Comportamiento",
};
function SectionTabs(){
  const realPath=usePathname();
  const pathname=realPath?tabAliases[realPath]??realPath:realPath;
  const params=useSearchParams();
  const section=sections.find(({links})=>links.length>1&&links.some(([href])=>href===pathname));
  if(!section)return null;
  const matchesQuery=(href:string)=>{
    const [path,query]=href.split("?");
    return Boolean(query)&&path===pathname&&[...new URLSearchParams(query)].every(([key,value])=>params.get(key)===value);
  };
  const current=section.links.map(([href])=>href).find(matchesQuery)??pathname;
  return <nav aria-label={section.label} className="mx-auto max-w-6xl px-4 pt-3 sm:px-8 lg:pt-6">
    <ul className="flex gap-x-[22px] overflow-x-auto border-b border-sf-border [scrollbar-width:none]">
      {section.links.map(([href,label])=><li key={href} className="shrink-0"><Link href={href} aria-label={phoneTabs[href]?label:undefined} aria-current={href===current?"page":undefined} className={"inline-flex min-h-11 items-center border-b-2 text-[.9375rem] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive "+(href===current?"border-sf-bronze text-sf-heading":"border-transparent text-sf-muted hover:text-sf-heading")}>{phoneTabs[href]?<><span className="sm:hidden">{phoneTabs[href]}</span><span className="hidden sm:inline">{label}</span></>:label}</Link></li>)}
    </ul>
  </nav>;
}

/** Admin chrome (owner approval 19/12/2026): deep olive menu with one entry per task on desktop; menu, search and «Nueva venta» on top of the phone. */
export function AdminNav(){
  const pathname=usePathname();
  // Open only on the screen where it was opened: any navigation closes it.
  const [openOn,setOpenOn]=useState<string|null>(null);
  const open=openOn===pathname;
  const setOpen=(value:boolean)=>setOpenOn(value?pathname:null);
  useEffect(()=>{
    if(!open)return;
    const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")setOpenOn(null);};
    window.addEventListener("keydown",onKey);
    return ()=>window.removeEventListener("keydown",onKey);
  },[open]);
  const here=destination(pathname);
  return <>
    <aside data-admin-sidebar className={(open?"fixed inset-0 z-50 flex bg-sf-night/40":"hidden")+" lg:fixed lg:inset-y-0 lg:right-auto lg:left-0 lg:z-40 lg:flex lg:bg-transparent"} onClick={event=>{if(event.target===event.currentTarget)setOpen(false);}}>
      <div className="flex h-full w-[280px] max-w-[85vw] flex-col gap-4 overflow-y-auto [scrollbar-width:none] bg-linear-to-b from-sf-menu to-sf-menu-deep px-3.5 py-5 lg:w-[15.5rem]">
        <div className="flex items-center justify-between gap-2 px-2">
          <Link href="/admin" className={"flex items-center gap-3 rounded-xl text-[1.0625rem] font-semibold tracking-wide text-sf-surface "+onMenu}><AdminBrandMark/>SFSTORE</Link>
          <button type="button" aria-label="Cerrar menú" onClick={()=>setOpen(false)} className={"grid size-10 place-items-center rounded-xl text-sf-on-menu hover:bg-sf-surface/10 lg:hidden "+onMenu}><AdminIcon name="close"/></button>
        </div>
        <div className="hidden gap-2 lg:grid">
          <Link href="/admin/ventas/nueva" className={quick+" bg-sf-sand text-sf-night hover:bg-sf-sand-strong"}><AdminIcon name="plus"/>Nueva venta</Link>
          <button type="button" onClick={openAdminSearch} className={quick+" border border-sf-surface/15 bg-sf-surface/5 text-sf-surface hover:bg-sf-surface/10"}><AdminIcon name="search"/>Buscar<kbd className="ml-auto font-sans text-xs font-normal text-sf-on-menu">Ctrl K</kbd></button>
        </div>
        <nav aria-label="Administración" className="grid gap-[3px]">
          {sections.map(({label,links})=>{
            const current=links.some(([href])=>href===here);
            return <Link key={label} href={links[0][0]} aria-current={current?"page":undefined} onClick={()=>setOpen(false)} className={(current?item+" bg-sf-canvas text-sf-deep":idle)+(blockStart.has(label)?" mt-4":"")}><AdminIcon name={icons[label]} className={"size-5"+(current?" text-sf-bronze":"")}/>{label}</Link>;
          })}
        </nav>
        <form action={logoutAdmin} className="mt-auto"><PendingSubmitButton pendingLabel="Cerrando..." className={idle}><AdminIcon name="logout"/>Cerrar sesión</PendingSubmitButton></form>
      </div>
    </aside>
    <header className="sticky top-0 z-30 border-b border-sf-border/70 bg-sf-canvas/90 backdrop-blur lg:hidden">
      <div className="flex items-center gap-2.5 px-4 py-2.5 sm:px-8">
        <button type="button" aria-label="Abrir menú" aria-expanded={open} onClick={()=>setOpen(true)} className={topButton}><AdminIcon name="menu"/></button>
        <button type="button" onClick={openAdminSearch} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-sf-border bg-sf-surface px-3.5 text-left text-sm text-sf-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"><AdminIcon name="search" className="size-4"/>Buscar</button>
        <Link href="/admin/ventas/nueva" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-sf-olive px-4 text-sm font-semibold text-sf-surface transition-colors hover:bg-sf-olive-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"><AdminIcon name="plus" className="size-4"/>Nueva venta</Link>
      </div>
    </header>
    <GlobalSearchShortcut/>
    <Suspense><SectionTabs/></Suspense>
  </>;
}
