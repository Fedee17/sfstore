import { randomUUID } from "node:crypto";
import { adminMoney } from "@/lib/admin/money";
import Link from "next/link";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { FamilyForm } from "@/components/admin/products/family-forms";
import { requireAdminSession } from "@/lib/admin-session";
import { getProductFamilies } from "@/services/product-families";
import { getAdminCategories } from "@/services/admin";
const secondary = "inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40";
export default async function FamiliesPage({searchParams}:{searchParams:Promise<{page?:string}>}) {
 await requireAdminSession(); const query=await searchParams;
 const [result,categories]=await Promise.all([getProductFamilies(Number(query.page??1)),getAdminCategories()]);
 return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
 <Link href="/admin/productos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a productos</Link>
 <div className="mt-2 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl font-semibold tracking-tight">Familias y variantes</h1><p className="mt-1 text-sm text-sf-muted">Una publicación por familia; stock, costo e imágenes son de cada SKU.</p></div>
 <Link href="/admin/productos/familias/precios" className={secondary}>Ajustar precios de familias</Link></div>
 <div className="mt-6 grid items-start gap-6 lg:grid-cols-2"><div className="grid gap-3">{result.families.map(f=><Link key={f.id} href={`/admin/productos/familias/${f.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 transition hover:border-sf-olive/40"><span className="min-w-0 break-words font-semibold">{f.name}</span><span className="shrink-0 text-sm text-sf-muted">Lista {adminMoney(Number(f.base_price))}</span></Link>)}
 {!result.total?<p className="rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">No hay familias todavía.</p>:null}<nav aria-label="Páginas de familias" className="flex flex-wrap items-center gap-3 text-sm">{result.page>1?<Link className={secondary} href={`?page=${result.page-1}`}>Anterior</Link>:null}<span className="text-sf-muted">Página {result.page} · {result.total} familias</span>{result.page*result.pageSize<result.total?<Link className={secondary} href={`?page=${result.page+1}`}>Siguiente</Link>:null}</nav></div>
 {categories.error?<p role="alert" className="rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">{categories.error}</p>:<FamilyForm id={randomUUID()} categories={categories.data??[]}/>}</div></section></main>;
}
