import { adminMoney } from "@/lib/admin/money";
import type { Money } from "@/lib/commercial-reporting/contracts";
import type { CommercialListOptions } from "@/lib/commercial-reporting/list-reader";

export const displayMoney=(value:Money|null|undefined)=>value==null?"Costo no disponible":adminMoney(Number(value));
export const displayCents=(value:number)=>adminMoney(value/100);
export function displayDate(value:string){return new Intl.DateTimeFormat("es-AR",{timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));}
export const paymentLabels:Record<string,string>={pending:"Pendiente",partial:"Pago parcial",paid:"Pagada",approved:"Aprobado",refunded:"Reintegrada",rejected:"Rechazado"};
export type HistoryParams={searchParams?:Promise<Record<string,string|string[]|undefined>>};
export function scalar(value:string|string[]|undefined){return typeof value==="string"?value:"";}
export function listOptions(kind:"sales"|"purchases",params:Record<string,string|string[]|undefined>):CommercialListOptions{
 const origin=scalar(params.origin),channel=scalar(params.channel),page=Number(scalar(params.page)||1);
 return{kind,origin:origin==="current"||origin==="historical"?origin:"all",page,
  channel:channel==="store"||channel==="web"||channel==="order"?channel:"all",paymentStatus:"",date:scalar(params.date),search:scalar(params.search),from:scalar(params.from),to:scalar(params.to),month:scalar(params.month),...(kind==="sales"?{pending:scalar(params.pending)==="1",allDates:scalar(params.period)==="all"}:{})};
}
