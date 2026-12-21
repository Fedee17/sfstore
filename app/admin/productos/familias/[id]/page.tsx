import { randomUUID } from "node:crypto";
import { adminMoney } from "@/lib/admin/money";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { PageNav, initial } from "@/components/admin/families/family-parts";
import { RowFigure, dangerNote, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import { FamilyForm,OptionForm,ValueForm,VariantForm } from "@/components/admin/products/family-forms";
import { requireAdminSession } from "@/lib/admin-session";
import { countLabel } from "@/lib/admin/price-groups";
import { familyItemWord } from "@/lib/products/family-summary";
import { productStatusLabel } from "@/lib/products/product-availability";
import type { Variant } from "@/lib/products/variants";
import { getProductFamily,findSimpleFamilyProducts,getSimpleFamilyCandidate } from "@/services/product-families";
import { getAdminCategories } from "@/services/admin";

/** A product's row: name and stock, its price; only what is out of the ordinary gets a tag. */
function VariantRow({variant}:{variant:Variant}) {
 const tags=[variant.status!=="active"?productStatusLabel(variant.status):null,variant.stock<=0?"Sin stock":null,variant.commercial_blocked?"No se vende":!variant.web_visible?"Sólo mostrador":null,variant.cost===null?"Falta el costo":null].filter(Boolean);
 return <li className={rowItem}><PanelButton panel={`variant-${variant.id}`} className={rowClass}>
  <span aria-hidden="true" className={adminUi.thumb+" font-semibold"}>{initial(variant.name)}</span>
  <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="font-semibold wrap-anywhere">{variant.name}</span>{tags.map(tag=><span key={tag} className={adminUi.tag+" bg-sf-warning-soft text-sf-warning"}>{tag}</span>)}</span><span className="block text-sm text-sf-muted">Stock {variant.stock}</span></span>
  <RowFigure amount={adminMoney(Number(variant.price))}/>
 </PanelButton></li>;
}

export default async function FamilyPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string;search?:string;candidate?:string}>}) {
 await requireAdminSession(); const {id}=await params;const q=await searchParams;
 if(!/^[0-9a-f-]{36}$/i.test(id)) notFound();
 const [data,categories]=await Promise.all([getProductFamily(id,Number(q.page??1)),getAdminCategories()]);if(!data)notFound();
 const matches=q.search?await findSimpleFamilyProducts(data.family.category_id,q.search):[];
 const candidate=q.candidate&&/^[a-f0-9-]{36}$/i.test(q.candidate)?await getSimpleFamilyCandidate(q.candidate,data.family.category_id):null;
 const word=familyItemWord(data.options), category=categories.data?.find(c=>c.id===data.family.category_id)?.name??"esta categoría";
 const following=data.variants.filter(v=>v.list_price_override===null), own=data.variants.filter(v=>v.list_price_override!==null);
 return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={adminUi.screen}>
 <Link href="/admin/productos/familias" className={adminUi.link+" -ml-1 gap-1 no-underline"}><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a familias</Link>
 <header className="mt-1 flex flex-wrap items-center justify-between gap-3"><h1 className={adminUi.title}>{data.family.name}</h1>
  {data.options.length?<PanelButton panel="variant-new" className={adminUi.secondary}>Agregar {word}</PanelButton>:null}</header>

 <div className="mt-6 max-w-xl">{categories.error?<p role="alert" className={dangerNote}>{categories.error}</p>:<FamilyForm family={data.family} id={id} categories={categories.data??[]}/>}</div>

 {data.options.length?null:<section className="mt-8 max-w-xl" aria-labelledby="family-options"><h2 id="family-options" className={adminUi.subtitle+" mb-3"}>Colores y modelos</h2><OptionForm familyId={id}/></section>}

 {following.length?<section className="mt-8" aria-labelledby="family-following"><h2 id="family-following" className={adminUi.subtitle}>Siguen el precio de la familia</h2><ul className={adminUi.list+" mt-3"}>{following.map(v=><VariantRow key={v.id} variant={v}/>)}</ul></section>:null}
 {own.length?<section className="mt-8" aria-labelledby="family-own"><h2 id="family-own" className={adminUi.subtitle}>Con precio propio</h2><ul className={adminUi.list+" mt-3"}>{own.map(v=><VariantRow key={v.id} variant={v}/>)}</ul></section>:null}
 {data.options.length&&!data.total?<p className={adminUi.empty+" mt-8"}>Todavía no hay productos en esta familia.</p>:null}
 <PageNav label="Páginas de productos de la familia" page={data.page} pageSize={data.pageSize} total={data.total} summary={countLabel(data.total,"producto","productos")}/>

 <div className="mt-8 max-w-2xl">
  {data.options.length?<More title="Colores y modelos" hint={data.options.map(o=>o.name).join(", ")}><div className="grid gap-6">
   {data.total===0?<OptionForm familyId={id}/>:<p className="text-sm text-sf-muted">Con productos cargados se pueden sumar valores; las combinaciones se conservan.</p>}
   {data.options.map(o=><ValueForm key={o.id} familyId={id} option={o}/>)}
  </div></More>:null}
  <details open={Boolean(q.search||candidate)} className="border-y border-sf-border">
   <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-sf-olive select-none focus-visible:outline-2 focus-visible:outline-sf-olive">Sumar un producto ya cargado</summary>
   <div className="grid gap-3 pb-4">
    <form method="get" className="flex flex-wrap items-end gap-3"><label className="grid min-w-0 flex-1 gap-1.5 text-sm font-semibold">Nombre o código<input name="search" minLength={2} maxLength={80} defaultValue={q.search} className={adminUi.field} required/></label><button className={adminUi.secondary}>Buscar</button></form>
    <p className="text-sm text-sf-muted">Sólo de {category}, sin familia. No cambia su stock.</p>
    {matches.length?<ul className={adminUi.list}>{matches.slice(0,20).map(p=><li key={p.id} className={rowItem}>{p.sku?<Link href={`?candidate=${p.id}`} className={rowClass}><span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{p.name}</span><span className="block text-sm text-sf-muted">{p.sku} · Stock {p.stock}</span></span><RowFigure amount={adminMoney(Number(p.price))}/></Link>
     :<p className={rowClass}><span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{p.name}</span><span className="block text-sm text-sf-muted">Sin código no se puede sumar.</span></span><Link className={adminUi.link} href={`/admin/productos/${p.id}/editar`}>Asignarle un SKU</Link></p>}</li>)}</ul>:null}
    {matches.length>20?<p className="text-sm text-sf-muted">Hay más. Escribí algo más preciso.</p>:q.search&&!matches.length?<p className="text-sm text-sf-muted">Sin coincidencias elegibles.</p>:null}
    {candidate?<div className="mt-3 grid gap-3 border-t border-sf-border pt-4"><h2 className={adminUi.subtitle}>Sumar {candidate.name}</h2><VariantForm id={candidate.id} candidate family={data.family} options={data.options} variant={candidate}/></div>:null}
   </div>
  </details>
 </div>

 {data.variants.map(v=><SidePanel key={v.id} id={`variant-${v.id}`} title={v.name}><VariantForm id={v.id} family={data.family} options={data.options} variant={v}/></SidePanel>)}
 {data.options.length?<SidePanel id="variant-new" title={`Agregar ${word}`}><VariantForm id={randomUUID()} family={data.family} options={data.options}/></SidePanel>:null}
 </section></main>;
}
