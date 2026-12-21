import { randomUUID } from "node:crypto";
import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { PageNav, initial } from "@/components/admin/families/family-parts";
import { RowFigure, dangerNote, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import { FamilyForm } from "@/components/admin/products/family-forms";
import { requireAdminSession } from "@/lib/admin-session";
import { adminMoney } from "@/lib/admin/money";
import { countLabel } from "@/lib/admin/price-groups";
import { getAdminCategories } from "@/services/admin";
import { getFamilyContexts } from "@/services/family-summaries";
import { getProductFamilies } from "@/services/product-families";

export default async function FamiliesPage({searchParams}:{searchParams:Promise<{page?:string}>}) {
 await requireAdminSession(); const query=await searchParams;
 const [result,categories]=await Promise.all([getProductFamilies(Number(query.page??1)),getAdminCategories()]);
 const contexts=await getFamilyContexts(result.families.map(f=>f.id));
 return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={adminUi.screen}>
 <header className="flex flex-wrap items-center justify-between gap-3"><h1 className={adminUi.title}>Familias</h1>
  <div className="flex flex-wrap gap-2"><Link href="/admin/productos/familias/precios" className={adminUi.secondary}>Cambiar precios</Link><PanelButton panel="family-new" className={adminUi.primary}>Nueva familia</PanelButton></div></header>
 {result.total?<ul className={adminUi.list+" mt-6"}>{result.families.map(f=><li key={f.id} className={rowItem}><Link href={`/admin/productos/familias/${f.id}`} className={rowClass}>
  <span aria-hidden="true" className={adminUi.thumb+" font-semibold"}>{initial(f.name)}</span>
  <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{f.name}</span><span className="block truncate text-sm text-sf-muted">{contexts.get(f.id)}</span></span>
  <RowFigure amount={adminMoney(Number(f.base_price))}/>
 </Link></li>)}</ul>:<p className={adminUi.empty+" mt-6"}>No hay familias todavía.</p>}
 <PageNav label="Páginas de familias" page={result.page} pageSize={result.pageSize} total={result.total} summary={countLabel(result.total,"familia","familias")}/>
 <SidePanel id="family-new" title="Nueva familia">
  {categories.error?<p role="alert" className={dangerNote}>{categories.error}</p>:<FamilyForm id={randomUUID()} categories={categories.data??[]}/>}
 </SidePanel>
 </section></main>;
}
