"use client";
import { useActionState } from "react";
import { adminMoney } from "@/lib/admin/money";
import Link from "next/link";
import { saveFamily,addOption,addValue,saveVariant } from "@/app/admin/productos/familias/actions";
import { initialVariantState,variantAvailability,type Family,type FamilyOption,type Variant } from "@/lib/products/variants";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { Facts } from "@/components/admin/orders/list-parts";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { stockAdjustmentHref } from "@/lib/admin/catalog-review";
import { productStatusLabel } from "@/lib/products/product-availability";
const field="grid min-w-0 gap-1.5 text-sm font-semibold";
const check="flex min-h-11 items-center gap-3";
const hint="text-sm text-sf-muted";
const form="grid content-start gap-4";
function Feedback({state}:{state:typeof initialVariantState}) {return state.message?<p role={state.ok?"status":"alert"} className={`rounded-2xl px-4 py-3 font-medium ${state.ok?"bg-sf-success-soft text-sf-success":"bg-sf-danger-soft text-sf-danger"}`}>{state.message}{state.ok&&state.familyId?<> <Link className={adminUi.link} href={`/admin/productos/familias/${state.familyId}`}>Ver familia actualizada</Link></>:null}</p>:null;}
function Save({label="Guardar",primary=true}:{label?:string;primary?:boolean}){return <PendingSubmitButton pendingLabel="Guardando…" className={(primary?adminUi.primary:adminUi.secondary)+" justify-self-start"}>{label}</PendingSubmitButton>;}

/** New family: name, category and price; an existing one: the price, with name, category and web address folded. */
export function FamilyForm({family,id,categories}:{family?:Family;id:string;categories:{id:string;name:string}[]}) {
 const [state,action]=useActionState(saveFamily,initialVariantState);
 const category=categories.find(c=>c.id===family?.category_id)?.name;
 const details=<>
  <label className={field}>Nombre<input className={adminUi.field} name="name" required maxLength={160} defaultValue={family?.name}/></label>
  <label className={field}>Categoría<select className={adminUi.field} name="categoryId" defaultValue={family?.category_id} required>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 </>;
 const slug=<More title="Dirección en la web" hint={family?.slug||"sale del nombre"}><label className={field}>Dirección en la web<input className={adminUi.field} name="slug" defaultValue={family?.slug} maxLength={160}/></label></More>;
 return <form key={family?.revision??id} action={action} className={form}>
 <input type="hidden" name="familyId" value={id}/><input type="hidden" name="revision" value={family?.revision??0}/>
 {family?null:details}
 <label className={field}>Precio de lista de la familia<input className={adminUi.field+(family?" max-w-60 text-xl font-semibold":"")} name="price" type="number" min="0" step="0.01" required defaultValue={family?.base_price}/></label>
 {family?<p className={hint}>Cambia sólo a los que siguen el precio de la familia.</p>:null}
 {family?<More title="Nombre, categoría y dirección web" hint={`${family.name} · ${category??"sin categoría"}`}><div className={form}>{details}{slug}</div></More>:slug}
 <Save label={family?"Guardar":"Crear familia"}/><Feedback state={state}/></form>;
}
export function OptionForm({familyId}:{familyId:string}) {
 const [state,action]=useActionState(addOption,initialVariantState);
 return <form action={action} className={form}><input type="hidden" name="familyId" value={familyId}/>
 <label className={field}>¿En qué cambian? (por ejemplo, Color)<input className={adminUi.field} name="name" maxLength={60} required/></label>
 <label className={field}>¿Cuáles hay? Uno por renglón<textarea className={adminUi.field+" min-h-28 py-2.5"} name="values" maxLength={2000} required placeholder={"Negro\nVerde"}/></label>
 <p className={hint}>Cargá todas antes del primer producto; después se pueden sumar valores.</p><Save/><Feedback state={state}/></form>;
}
export function ValueForm({familyId,option}:{familyId:string;option:FamilyOption}) {
 const [state,action]=useActionState(addValue,initialVariantState);
 return <form action={action} className={form}><h3 className="font-semibold">{option.name}<span className="block font-normal text-sf-muted">{option.values.map(v=>v.label).join(", ")}</span></h3>
 <input type="hidden" name="familyId" value={familyId}/><input type="hidden" name="optionId" value={option.id}/>
 <div className="flex flex-wrap items-end gap-3"><label className={field+" flex-1"}>Otro valor<input className={adminUi.field} name="label" maxLength={80} required/></label><Save label="Agregar" primary={false}/></div><Feedback state={state}/></form>;
}
/** One product of the family: read in the panel, with what changes (options of a used product only read). */
export function VariantForm({family,options,variant,id,candidate=false}:{family:Family;options:FamilyOption[];variant?:Variant;id:string;candidate?:boolean}) {
 const [state,action]=useActionState(saveVariant,initialVariantState);
 const locked=!!variant&&!candidate;
 return <form key={variant?.version??id} action={action} className={form}>
 <input type="hidden" name="familyId" value={family.id}/><input type="hidden" name="productId" value={id}/><input type="hidden" name="version" value={variant?.version??""}/><input type="hidden" name="new" value={variant?"no":"yes"}/>
 {variant?<><Facts rows={[
  ["Código (SKU)",variant.sku],
  ["Estado",productStatusLabel(variant.status)],
  ["Stock",String(variant.stock)],
  ["Precio de lista",adminMoney(Number(variant.price))],
  ["Costo",variant.cost===null?"Falta el costo":adminMoney(Number(variant.cost))],
  ["Dónde se vende",variantAvailability(variant.web_visible,variant.commercial_blocked)],
 ]}/>
 <p className="flex flex-wrap gap-x-5"><Link className={adminUi.link} href={`/admin/productos/${id}/editar`}>Fotos y datos</Link>
 {candidate?null:<><Link className={adminUi.link} href={stockAdjustmentHref(variant)}>Ajustar stock</Link><Link className={adminUi.link} href={`/admin/inventario?view=movements&product=${encodeURIComponent(id)}`}>Ver movimientos</Link></>}</p></>:<>
 <label className={field}>Nombre<input className={adminUi.field} name="name" required maxLength={160} placeholder={`${family.name} — Negro`}/></label>
 <label className={field}>Código (SKU)<input className={adminUi.field} name="sku" required maxLength={100}/></label>
 <More title="Dirección en la web" hint="sale del nombre"><label className={field}>Dirección en la web<input className={adminUi.field} name="slug" maxLength={160}/></label></More></>}
 {options.map(o=><label key={o.id} className={field}>{o.name}<select aria-label={o.name} className={adminUi.field+" disabled:opacity-60"} name={locked?undefined:`option:${o.id}`} disabled={locked} defaultValue={variant?.variant_choices[o.id]??""} required><option value="" disabled>Elegí un valor</option>{o.values.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select>{locked?<input type="hidden" name={`option:${o.id}`} value={variant.variant_choices[o.id]}/>:null}</label>)}
 <fieldset className="grid gap-1"><legend className="pb-1 text-sm font-semibold">Precio de lista</legend>
  <label className={check}><input className="size-5 accent-sf-olive" type="radio" name="inherit" value="on" disabled={candidate} defaultChecked={!candidate&&(!variant||variant.list_price_override===null)}/> El de la familia ({adminMoney(Number(family.base_price))})</label>
  <label className={check}><input className="size-5 accent-sf-olive" type="radio" name="inherit" value="" defaultChecked={candidate||(!!variant&&variant.list_price_override!==null)}/> Precio propio</label>
  <label className={field}><span className="sr-only">Precio propio</span><input className={adminUi.field+" read-only:opacity-70"} type="number" name="override" min="0" step="0.01" placeholder="Sólo si tiene precio propio" readOnly={candidate} defaultValue={candidate?variant?.price:variant?.list_price_override??""}/></label>
 </fieldset>
 <fieldset className="grid gap-1"><legend className="pb-1 text-sm font-semibold">Dónde se vende</legend>
  <label className={check}><input className="size-5 accent-sf-olive" type="checkbox" name="webVisible" defaultChecked={variant?.web_visible??false}/> También en la web, cuando esté activo</label>
  <label className={check}><input className="size-5 accent-sf-olive" type="checkbox" name="blocked" defaultChecked={variant?.commercial_blocked??false}/> En ningún lado (no cancela pedidos ni reservas)</label>
 </fieldset>
 {candidate?<p className={hint}>Conserva su precio, stock, costo y fotos. No reparte unidades entre variantes.</p>:variant?null:<p className={hint}>Se crea como borrador, sin stock y sin costo.</p>}
 <Save label={candidate?"Sumar a la familia":variant?"Guardar":"Agregar"}/><Feedback state={state}/></form>;
}
