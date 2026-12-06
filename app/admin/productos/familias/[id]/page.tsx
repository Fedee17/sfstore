import { randomUUID } from "node:crypto";
import { adminMoney } from "@/lib/admin/money";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { FamilyForm,OptionForm,ValueForm,VariantForm } from "@/components/admin/products/family-forms";
import { requireAdminSession } from "@/lib/admin-session";
import { getProductFamily,findSimpleFamilyProducts,getSimpleFamilyCandidate } from "@/services/product-families";
import { getAdminCategories } from "@/services/admin";
const secondary = "inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40";
export default async function FamilyPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string;search?:string;candidate?:string}>}) {
 await requireAdminSession(); const {id}=await params;const q=await searchParams;
 if(!/^[0-9a-f-]{36}$/i.test(id)) notFound();
 const [data,categories]=await Promise.all([getProductFamily(id,Number(q.page??1)),getAdminCategories()]);if(!data)notFound();
 const matches=q.search?await findSimpleFamilyProducts(data.family.category_id,q.search):[];
 const candidate=q.candidate&&/^[a-f0-9-]{36}$/i.test(q.candidate)?await getSimpleFamilyCandidate(q.candidate,data.family.category_id):null;
 return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
 <Link href="/admin/productos/familias" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a familias</Link><h1 className="mt-2 text-3xl font-semibold tracking-tight">{data.family.name}</h1>
 <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">{categories.error?<p role="alert" className="rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">{categories.error}</p>:<FamilyForm family={data.family} id={id} categories={categories.data??[]}/>}
 <div className="grid gap-4">{data.total===0?<OptionForm familyId={id}/>:<p className="text-sm text-sf-muted">Las combinaciones existentes se conservan; podés agregar valores.</p>}{data.options.map(o=><ValueForm key={o.id} familyId={id} option={o}/>)}</div></div>
 <section className="mt-6 grid gap-4 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5"><div><h2 className="text-xl font-semibold">Asociar un producto simple existente</h2>
 <p className="mt-1 text-sm text-sf-muted">De esta categoría y con SKU. No cambia su stock.</p></div>
 <form method="get" className="flex flex-wrap items-end gap-3"><label className="grid min-w-0 flex-1 gap-2 text-sm font-semibold sm:max-w-sm">Nombre o SKU<input name="search" minLength={2} maxLength={80} defaultValue={q.search} className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" required/></label><button className={secondary}>Buscar</button></form>
 {matches.slice(0,20).map(p=>p.sku?<Link key={p.id} href={`?candidate=${p.id}`} className="block rounded-xl bg-sf-canvas p-3 text-sm font-semibold text-sf-olive hover:underline">{p.name} · SKU {p.sku} · Lista {adminMoney(Number(p.price))} · Stock {p.stock}</Link>:<p key={p.id} className="rounded-xl bg-sf-canvas p-3 text-sm">{p.name} · Sin SKU, todavía no se puede asociar. <Link className="font-semibold text-sf-olive underline" href={`/admin/productos/${p.id}/editar`}>Asignarle un SKU</Link></p>)}
 {matches.length>20?<p className="text-sm text-sf-muted">Hay más resultados. Refiná la búsqueda.</p>:q.search&&!matches.length?<p className="text-sm text-sf-muted">Sin coincidencias elegibles.</p>:null}
 {candidate?<VariantForm id={candidate.id} candidate family={data.family} options={data.options} variant={candidate}/>:null}
 </section>
 <h2 className="mt-8 text-xl font-semibold">SKU de la familia</h2><div className="mt-4 grid items-start gap-6 lg:grid-cols-2">{data.variants.map(v=><VariantForm key={v.id} id={v.id} family={data.family} options={data.options} variant={v}/>)}
 {data.options.length?<VariantForm id={randomUUID()} family={data.family} options={data.options}/>:<p className="rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">Agregá opciones antes de crear variantes.</p>}</div>
 <nav aria-label="Páginas de SKU" className="mt-4 flex flex-wrap items-center gap-3 text-sm">{data.page>1?<Link className={secondary} href={`?page=${data.page-1}`}>Anterior</Link>:null}<span className="text-sf-muted">Página {data.page} · {data.total} SKU</span>{data.page*data.pageSize<data.total?<Link className={secondary} href={`?page=${data.page+1}`}>Siguiente</Link>:null}</nav>
 </section></main>;
}
