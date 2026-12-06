"use client";
import { useActionState } from "react";
import { adminMoney } from "@/lib/admin/money";
import Link from "next/link";
import { saveFamily,addOption,addValue,saveVariant } from "@/app/admin/productos/familias/actions";
import { initialVariantState,variantAvailability,type Family,type FamilyOption,type Variant } from "@/lib/products/variants";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { stockAdjustmentHref } from "@/lib/admin/catalog-review";
import { productStatusLabel } from "@/lib/products/product-availability";
const input="h-11 w-full min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 text-sm font-normal disabled:opacity-60";
const textarea="min-h-24 w-full min-w-0 rounded-xl border border-sf-border bg-sf-canvas p-3 text-sm font-normal";
const field="grid min-w-0 gap-2 text-sm font-semibold";
const check="flex min-h-11 items-center gap-3 text-sm";
const hint="text-sm text-sf-muted";
const link="font-semibold text-sf-olive underline-offset-4 hover:underline";
const box="grid content-start gap-4 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5";
function Feedback({state}:{state:typeof initialVariantState}) {return state.message?<p role={state.ok?"status":"alert"} className={`text-sm font-semibold ${state.ok?"text-sf-success":"text-sf-danger"}`}>{state.message}{state.ok&&state.familyId?<> <Link className={link} href={`/admin/productos/familias/${state.familyId}`}>Ver familia actualizada</Link></>:null}</p>:null;}
function Save(){return <PendingSubmitButton pendingLabel="Guardando…" className="h-11 justify-self-start rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong disabled:opacity-50">Guardar</PendingSubmitButton>;}
export function FamilyForm({family,id,categories}:{family?:Family;id:string;categories:{id:string;name:string}[]}) {
 const [state,action]=useActionState(saveFamily,initialVariantState);
 return <form key={family?.revision??id} action={action} className={box}><h2 className="text-xl font-semibold">{family?"Editar familia":"Crear familia"}</h2>
 <input type="hidden" name="familyId" value={id}/><input type="hidden" name="revision" value={family?.revision??0}/>
 <label className={field}>Nombre<input className={input} name="name" required maxLength={160} defaultValue={family?.name}/></label>
 <label className={field}>Slug<input className={input} name="slug" defaultValue={family?.slug} maxLength={160}/></label>
 <label className={field}>Categoría<select className={input} name="categoryId" defaultValue={family?.category_id} required>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label className={field}>Precio base de lista<input className={input} name="price" type="number" min="0" step="0.01" required defaultValue={family?.base_price}/></label>
 <p className={hint}>Sólo cambia el precio de los SKU que lo heredan. Las excepciones y el stock se conservan.</p><Save/><Feedback state={state}/></form>;
}
export function OptionForm({familyId}:{familyId:string}) {
 const [state,action]=useActionState(addOption,initialVariantState);
 return <form action={action} className={box}><h2 className="text-xl font-semibold">Agregar opción</h2><input type="hidden" name="familyId" value={familyId}/>
 <label className={field}>Nombre (por ejemplo, Color)<input className={input} name="name" maxLength={60} required/></label>
 <label className={field}>Valores, uno por renglón<textarea className={textarea} name="values" maxLength={2000} required placeholder={"Negro\nVerde"}/></label>
 <p className={hint}>Definí todas las dimensiones antes de crear el primer SKU. Después podés agregar valores.</p><Save/><Feedback state={state}/></form>;
}
export function ValueForm({familyId,option}:{familyId:string;option:FamilyOption}) {
 const [state,action]=useActionState(addValue,initialVariantState);
 return <form action={action} className={box}><h3 className="font-semibold">{option.name}: {option.values.map(v=>v.label).join(", ")}</h3>
 <input type="hidden" name="familyId" value={familyId}/><input type="hidden" name="optionId" value={option.id}/><label className={field}>Nuevo valor<input className={input} name="label" maxLength={80} required/></label><Save/><Feedback state={state}/></form>;
}
export function VariantForm({family,options,variant,id,candidate=false}:{family:Family;options:FamilyOption[];variant?:Variant;id:string;candidate?:boolean}) {
 const [state,action]=useActionState(saveVariant,initialVariantState);
 return <form key={variant?.version??id} action={action} className={box}><h2 className="text-xl font-semibold">{candidate?`Asociar ${variant?.name}`:variant?variant.name:"Agregar SKU"}</h2>
 <input type="hidden" name="familyId" value={family.id}/><input type="hidden" name="productId" value={id}/><input type="hidden" name="version" value={variant?.version??""}/><input type="hidden" name="new" value={variant?"no":"yes"}/>
 {variant?<><p className="text-sm">SKU: {variant.sku} · Estado: {productStatusLabel(variant.status)} · Stock: {variant.stock} · Precio lista: {adminMoney(Number(variant.price))} · Costo: {variant.cost===null?"Costo no disponible":adminMoney(Number(variant.cost))}</p>
 <p className={hint}>{variantAvailability(variant.web_visible,variant.commercial_blocked)}</p>
 <Link className={link} href={`/admin/productos/${id}/editar`}>Editar fotografías y datos del SKU</Link>
 {candidate?null:<p className="flex flex-wrap gap-4 text-sm"><Link className={link} href={stockAdjustmentHref(variant)}>Ajustar stock</Link><Link className={link} href={`/admin/inventario?view=movements&product=${encodeURIComponent(id)}`}>Ver movimientos</Link></p>}</>:<>
 <label className={field}>Nombre específico<input className={input} name="name" required maxLength={160} placeholder={`${family.name} — Negro`}/></label>
 <label className={field}>SKU único<input className={input} name="sku" required maxLength={100}/></label><label className={field}>Slug<input className={input} name="slug" maxLength={160}/></label>
 <p className={hint}>Se crea como borrador, sin stock y sin costo asignado. Las imágenes se administran en el editor existente.</p></>}
 {options.map(o=><label key={o.id} className={field}>{o.name}<select aria-label={o.name} className={input} name={variant&&!candidate?undefined:`option:${o.id}`} disabled={!!variant&&!candidate} defaultValue={variant?.variant_choices[o.id]??""} required><option value="" disabled>Elegí un valor</option>{o.values.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select>{variant&&!candidate?<input type="hidden" name={`option:${o.id}`} value={variant.variant_choices[o.id]}/>:null}</label>)}
 <label className={check}><input className="size-5" type="checkbox" name="inherit" disabled={candidate} defaultChecked={!candidate&&(!variant||variant.list_price_override===null)}/> Heredar precio base ({adminMoney(Number(family.base_price))})</label>
 <label className={field}>Excepción de precio lista (se usa sólo si no hereda)<input className={input} type="number" name="override" min="0" step="0.01" readOnly={candidate} defaultValue={candidate?variant?.price:variant?.list_price_override??""}/></label>
 <label className={check}><input className="size-5" type="checkbox" name="webVisible" defaultChecked={variant?.web_visible??false}/> Visible en web cuando esté activo</label>
 <label className={check}><input className="size-5" type="checkbox" name="blocked" defaultChecked={variant?.commercial_blocked??false}/> Bloqueado para nuevas ventas en todos los canales</label>
 {candidate?<p className="text-sm font-semibold">La asociación conserva ID, stock, costo, imágenes y precio actual como excepción. No reparte unidades entre variantes.</p>:null}
 <p className={hint}>Ocultar en web permite seguir vendiendo en mostrador. Bloquear no cancela pedidos ni reservas anteriores.</p><Save/><Feedback state={state}/></form>;
}
