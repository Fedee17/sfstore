import "server-only";
import { requireAdminActionSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/checkout/contract";
import { isKnownFixture } from "@/lib/commercial-reporting/evidence";
import { normalizeTrackingCode, type CheckoutShipment } from "@/lib/checkout/shipment";

export type ManualPaymentInput = { orderId: string; operationKey: string; amount: number; reference: string; received: boolean };
export async function confirmManualCheckoutPayment(input: ManualPaymentInput) {
  const admin = await requireAdminActionSession();
  if (!isUuid(input.orderId) || !isUuid(input.operationKey) || !input.received || !Number.isFinite(input.amount)
    || input.amount <= 0 || Math.round(input.amount * 100) / 100 !== input.amount || input.reference.length > 200) throw new Error("Datos de confirmación inválidos.");
  const { data, error } = await getSupabaseAdminClient().rpc("confirm_checkout_manual_payment", {
    p_order_id: input.orderId, p_operation_key: input.operationKey, p_admin_id: admin.id,
    p_amount: input.amount, p_reference: input.reference.trim() || null,
  });
  if (error || !data) throw new Error("No se pudo acreditar el pago. Verificá importe, referencia, vencimiento y estado del pedido antes de reintentar.");
  return data;
}
export async function releaseExpiredCheckoutReservations() {
  await requireAdminActionSession();
  const { data, error } = await getSupabaseAdminClient().rpc("expire_checkout_reservations", { p_limit: 100 });
  if (error || !data) throw new Error("No se pudieron liberar las reservas vencidas.");
  return data as { released: number; failures: { orderId: string; code: string }[] };
}
// Refund Mercado Pago reported for the charge that paid the order (register_checkout_mercadopago_refund).
export type CheckoutMercadoPagoRefund = { provider_payment_id:string; refunded_amount:number; full_refund:boolean; stock_returned:boolean; detected_at:string };
export type CheckoutDelivery = { address:string|null; city:string|null; province:string|null; postal_code:string|null; cost:number|null };
export type AdminCheckoutRow = { order_id: string; operation_key: string; state: string; expires_at: string; created_at?: string; buyer_id:string; payment_status:string; customer?:{name:string|null;phone:string|null}; items?:{product_name:string;quantity:number}[]; report?:{status:string;reported_at:string;rejection_reason?:string;overdue:boolean}; history:{event:string;created_at:string;details:Record<string,unknown>}[]; shipping_method?:string|null; shipping_carrier?:string|null; delivery?:CheckoutDelivery|null; mercadopago?:{price_mode:string|null;installments:number|null}|null; shipment?:CheckoutShipment|null; refund?:CheckoutMercadoPagoRefund|null; result: { orderNumber: string; total: number; paymentMethod?: string } };
type CheckoutAdminClient = ReturnType<typeof getSupabaseAdminClient>;
type CheckoutOperationRow = { order_id:string; buyer_id:string; state:string; expires_at:string; created_at:string; result:AdminCheckoutRow["result"] };
const OPERATION_COLUMNS = "order_id,buyer_id,state,expires_at,created_at,result";
export const CHECKOUT_DELIVERY_LIMIT = 200;

/** Adds buyer, address, items, payment, shipment, refund and audit to each operation. Any missing piece throws. */
async function hydrateCheckoutRows(client: CheckoutAdminClient, rows: CheckoutOperationRow[]) {
  const ids=rows.map(row=>row.order_id);
  if(!ids.length)return [] as AdminCheckoutRow[];
  const [reports,audit,policy,payments,shipments,refunds,charges]=await Promise.all([client.from("checkout_payment_reports").select("order_id,status,reported_at,rejection_reason").in("order_id",ids),client.from("checkout_audit").select("order_id,event,created_at,details").in("order_id",ids).order("created_at",{ascending:false}).limit(1000),client.from("checkout_reservation_policy").select("review_hours").eq("id",true).single(),client.from("orders").select("id,payment_status,shipping_method,shipping_carrier,shipping_address,shipping_city,shipping_province,shipping_postal_code,shipping_cost,customers(full_name,phone),order_items(product_name,quantity)").in("id",ids),client.from("checkout_order_shipments").select("order_id,tracking_code,dispatched_at,delivered_at").in("order_id",ids),client.from("checkout_mercadopago_refunds").select("order_id,provider_payment_id,refunded_amount,full_refund,stock_returned,detected_at").in("order_id",ids),client.from("checkout_mercadopago_payments").select("order_id,price_mode,installments").eq("status","approved").in("order_id",ids)]);
  if(reports.error||audit.error||policy.error||payments.error||shipments.error||refunds.error||charges.error)throw new Error("No se pudo leer la auditoría del checkout.");
  return rows.map(row=>{
    const report=reports.data?.find(r=>r.order_id===row.order_id);
    const detail=payments.data?.find(p=>p.id===row.order_id);
    if(!detail)throw new Error("No se pudo completar el detalle del pedido.");
    const customer=Array.isArray(detail.customers)?detail.customers[0]:detail.customers;
    const shipment=shipments.data?.find(s=>s.order_id===row.order_id);
    const refund=refunds.data?.find(r=>r.order_id===row.order_id);
    const charge=charges.data?.find(c=>c.order_id===row.order_id);
    return {...row,payment_status:detail.payment_status,shipping_method:detail.shipping_method,shipping_carrier:detail.shipping_carrier,
      delivery:{address:detail.shipping_address,city:detail.shipping_city,province:detail.shipping_province,postal_code:detail.shipping_postal_code,cost:detail.shipping_cost==null?null:Number(detail.shipping_cost)},
      mercadopago:charge?{price_mode:charge.price_mode,installments:charge.installments}:null,
      shipment:shipment?{tracking_code:shipment.tracking_code,dispatched_at:shipment.dispatched_at,delivered_at:shipment.delivered_at}:null,refund:refund?{provider_payment_id:refund.provider_payment_id,refunded_amount:Number(refund.refunded_amount),full_refund:refund.full_refund,stock_returned:refund.stock_returned,detected_at:refund.detected_at}:null,customer:{name:customer?.full_name??null,phone:customer?.phone??null},items:detail.order_items??[],operation_key:crypto.randomUUID(),report:report?{...report,overdue:report.status==="pending"&&Date.parse(report.reported_at)<Date.now()-policy.data.review_hours*3600000}:undefined,history:(audit.data??[]).filter(a=>a.order_id===row.order_id)};
  }) as AdminCheckoutRow[];
}

export async function listManualCheckoutOrders(page=0,pendingOnly=false) {
  await requireAdminActionSession();
  if(!Number.isSafeInteger(page)||page<0||page>10000)throw new Error("Página inválida.");
  const client=getSupabaseAdminClient();
  let pendingIds:string[]|null=null;
  if(pendingOnly){
    const result=await client.from("checkout_payment_reports").select("order_id",{count:"exact"}).eq("status","pending").order("reported_at").order("order_id").range(page*100,page*100+99);
    if(result.error||result.count===null||result.data?.length!==Math.min(100,Math.max(0,result.count-page*100)))throw new Error("No se pudo completar la consulta de avisos pendientes.");
    pendingIds=result.data.map(row=>row.order_id);
    if(!pendingIds.length)return [];
  }
  let query=client.from("checkout_operations").select(OPERATION_COLUMNS).order("created_at",{ascending:pendingOnly}).order("order_id");
  if(pendingIds)query=query.in("order_id",pendingIds);
  const offset=pendingIds?0:page*100;
  const { data, error } = await query.range(offset,offset+99);
  if (error) throw new Error("No se pudieron leer los pedidos web.");
  if(pendingIds&&data?.length!==pendingIds.length)throw new Error("Los avisos cambiaron durante la consulta. Recargá la bandeja.");
  return hydrateCheckoutRows(client,(data??[]) as CheckoutOperationRow[]);
}

/** Every web order still waiting for its payment, the first to expire on top. A partial read throws. */
export async function listUnpaidCheckoutOrders() {
  await requireAdminActionSession();
  const client=getSupabaseAdminClient();
  const { data, count, error } = await client.from("checkout_operations").select(OPERATION_COLUMNS,{count:"exact"}).eq("state","pending").order("expires_at").order("order_id").limit(200);
  if(error||!data||count!==data.length)throw new Error("No se pudieron leer todas las reservas sin pagar.");
  return hydrateCheckoutRows(client,data as CheckoutOperationRow[]);
}

/** Orders Mercado Pago refunded in full since `since`, to tell their buyers. Read only; a partial read throws. */
export async function listRecentCheckoutRefunds(since:string) {
  await requireAdminActionSession();
  const client=getSupabaseAdminClient();
  const refunds=await client.from("checkout_mercadopago_refunds").select("order_id",{count:"exact"}).eq("full_refund",true).gte("detected_at",since).order("detected_at",{ascending:false}).limit(100);
  if(refunds.error||!refunds.data||refunds.count!==refunds.data.length)throw new Error("No se pudieron leer los reembolsos recientes.");
  const ids=[...new Set(refunds.data.map(row=>row.order_id as string))];
  if(!ids.length)return [];
  const { data, error } = await client.from("checkout_operations").select(OPERATION_COLUMNS).in("order_id",ids);
  if(error||data?.length!==ids.length)throw new Error("No se pudieron leer los pedidos reembolsados.");
  return hydrateCheckoutRows(client,data as CheckoutOperationRow[]);
}

/** One web order by id, for the admin search link. Null when it is not a web order. */
export async function getCheckoutOrder(orderId:string) {
  await requireAdminActionSession();
  if(!isUuid(orderId))return null;
  const client=getSupabaseAdminClient();
  const { data, error } = await client.from("checkout_operations").select(OPERATION_COLUMNS).eq("order_id",orderId).maybeSingle();
  if(error)throw new Error("No se pudo leer el pedido web.");
  return data?(await hydrateCheckoutRows(client,[data as CheckoutOperationRow]))[0]:null;
}

/** Paid web orders not delivered yet: never dispatched, or dispatched and still on the way. Over the limit it throws. */
async function checkoutDeliveryIds(client: CheckoutAdminClient) {
  const [waiting,onTheWay]=await Promise.all([
    client.from("orders").select("id,checkout_operations!inner(state),checkout_order_shipments(order_id)",{count:"exact"}).eq("payment_status","paid").eq("checkout_operations.state","confirmed").is("checkout_order_shipments",null).limit(CHECKOUT_DELIVERY_LIMIT),
    client.from("checkout_order_shipments").select("order_id,orders!inner(payment_status)",{count:"exact"}).is("delivered_at",null).eq("orders.payment_status","paid").limit(CHECKOUT_DELIVERY_LIMIT),
  ]);
  if(waiting.error||onTheWay.error||!waiting.data||!onTheWay.data||waiting.count===null||onTheWay.count===null)throw new Error("No se pudieron leer los pedidos por entregar.");
  if(waiting.count!==waiting.data.length||onTheWay.count!==onTheWay.data.length)throw new Error(`Hay más de ${CHECKOUT_DELIVERY_LIMIT} pedidos por entregar; no se muestran resultados parciales.`);
  return [...new Set([...waiting.data.map(row=>row.id as string),...onTheWay.data.map(row=>row.order_id as string)])].filter(id=>!isKnownFixture("order",id));
}

/** Owner request 04/12/2026: the default inbox lists what has to leave the store, oldest first. */
export async function listCheckoutOrdersToDeliver() {
  await requireAdminActionSession();
  const client=getSupabaseAdminClient();
  const ids=await checkoutDeliveryIds(client);
  if(!ids.length)return [];
  const { data, error } = await client.from("checkout_operations").select(OPERATION_COLUMNS).in("order_id",ids).order("created_at",{ascending:true}).order("order_id");
  if(error||data?.length!==ids.length)throw new Error("Los pedidos cambiaron durante la consulta. Recargá la bandeja.");
  return (await hydrateCheckoutRows(client,data as CheckoutOperationRow[])).filter(order=>order.payment_status==="paid"&&order.state==="confirmed"&&!order.shipment?.delivered_at);
}

/** Counters for the tabs and the home to-do list. A failed count throws; it is never shown as zero. */
export async function countCheckoutInboxes() {
  await requireAdminActionSession();
  const client=getSupabaseAdminClient();
  const [deliver,quotes,reports]=await Promise.all([
    checkoutDeliveryIds(client).then(ids=>ids.length),
    client.from("checkout_shipping_quote_requests").select("id",{count:"exact",head:true}).eq("status","requested"),
    client.from("checkout_payment_reports").select("order_id",{count:"exact",head:true}).eq("status","pending"),
  ]);
  if(quotes.error||quotes.count===null||reports.error||reports.count===null)throw new Error("No se pudieron contar los pedidos web.");
  return { deliver, quotes:quotes.count, reports:reports.count };
}

/** Pending web reservations that expire up to `until`, read only, for the home to-do list. A partial read throws. */
export async function listExpiringCheckoutReservations(until: string) {
  await requireAdminActionSession();
  if (!Number.isFinite(Date.parse(until))) throw new Error("Fecha inválida.");
  const client = getSupabaseAdminClient();
  const { data, count, error } = await client.from("checkout_operations").select("order_id,expires_at", { count: "exact" })
    .eq("state", "pending").lte("expires_at", until).order("expires_at").order("order_id").limit(500);
  if (error || !data || count !== data.length) throw new Error("No se pudieron leer las reservas web.");
  if (!data.length) return [];
  const reports = await client.from("checkout_payment_reports").select("order_id").eq("status", "pending").in("order_id", data.map(row => row.order_id));
  if (reports.error) throw new Error("No se pudieron leer los avisos de pago.");
  const reported = new Set((reports.data ?? []).map(row => row.order_id));
  return data.map(row => ({ expires_at: row.expires_at as string, reported: reported.has(row.order_id) }));
}

export async function listShippingQuotationRequests() {
  await requireAdminActionSession();
  const client = getSupabaseAdminClient();
  const { data,error } = await client.from("checkout_shipping_quote_requests").select("id,request,created_at,status,shipping_fee,quoted_total,valid_until,accepted_order_id").in("status",["requested","resolved"]).order("created_at",{ascending:false}).limit(100);
  if (error) throw new Error("No se pudieron leer las solicitudes de cotización.");
  const quotes = (data??[]) as {id:string;created_at:string;status:string;shipping_fee:number|null;quoted_total:number|null;valid_until:string|null;accepted_order_id:string|null;request:{customer:{fullName:string;phone:string;email?:string};shipping:{province:string;city:string;postalCode:string;address:string;carrier?:string};items:{productId:string;quantity:number}[]}}[];
  if (!quotes.length) return [];
  const ids = [...new Set(quotes.flatMap(quote=>quote.request.items.map(item=>item.productId)))];
  const products = await client.from("products").select("id,name").in("id",ids);
  if (products.error) throw new Error("No se pudieron leer los productos de las cotizaciones.");
  const names = new Map((products.data??[]).map(product=>[product.id,product.name]));
  return quotes.map(quote=>({...quote,items:quote.request.items.map(item=>({...item,name:names.get(item.productId)??"Producto no disponible"}))}));
}

export async function rejectReportedCheckoutPayment(orderId:string,reason:string) {
 const admin=await requireAdminActionSession();
 if(!isUuid(orderId)||reason.trim().length<5||reason.length>500)throw new Error("Motivo inválido.");
 const r=await getSupabaseAdminClient().rpc("reject_checkout_payment_report",{p_order_id:orderId,p_admin_id:admin.id,p_reason:reason.trim()});
 if(r.error)throw new Error("No se pudo rechazar y liberar la reserva.");
}
export async function authorizeBuyerException(form:FormData) {
 const admin=await requireAdminActionSession();const buyer=String(form.get("buyerId")??"");
 if(!isUuid(buyer))throw new Error("Comprador inválido.");
 const numbers=["hours","pending","units","productUnits","reports"].map(key=>Number(form.get(key)));
 if(numbers.some(n=>!Number.isInteger(n)||n<1))throw new Error("Límites inválidos.");
 const r=await getSupabaseAdminClient().rpc("set_checkout_buyer_exception",{p_buyer_id:buyer,p_admin_id:admin.id,p_hours:numbers[0],p_pending:numbers[1],p_units:numbers[2],p_product_units:numbers[3],p_reports:numbers[4],p_reason:String(form.get("reason")??"")});
 if(r.error)throw new Error("No se pudo autorizar la excepción.");
}

export type CheckoutExpirationHealth = {
  monitoringEnabled: boolean; intervalSeconds: number; due: number; oldestDueAt: string | null;
  protectedReports: number; lastProgressAt: string | null; heartbeatOverdue: boolean; backlogOverdue: boolean;
  lastRunStatus: string | null; recentRuns: { finished_at: string; status: string; released: number; due_after: number; failed_orders: number }[];
};
export async function getCheckoutExpirationHealth(): Promise<CheckoutExpirationHealth> {
  await requireAdminActionSession();
  const { data, error } = await getSupabaseAdminClient().rpc("get_checkout_expiration_health");
  if (error || !data) throw new Error("No se pudo consultar la supervisión de reservas.");
  return { ...data, backlogOverdue: data.backlogOverdue === true } as CheckoutExpirationHealth;
}

export async function approveShippingQuotation(quoteId:string,fee:number) {
 const admin=await requireAdminActionSession();
 if(!isUuid(quoteId)||!Number.isFinite(fee)||fee<0||fee>9999999||Math.round(fee*100)/100!==fee)throw new Error("Cotización inválida.");
 const {data,error}=await getSupabaseAdminClient().rpc("approve_checkout_shipping_quote",{p_quote_id:quoteId,p_admin_id:admin.id,p_fee:fee});
 if(error||!data)throw new Error("No se pudo registrar la cotización.");
 return data as {total:number;shippingFee:number};
}

// Mercado Pago charges that did not confirm their order (second payment, expired reservation, mismatch). Open ones
// first; refund or review is decided and done by an administrator in Mercado Pago, then recorded here.
export type MercadoPagoReview = {
  provider_payment_id: string; order_id: string | null; review_kind: "refund" | "review"; price_mode: string | null; method: string | null;
  installments: number | null; amount: number | null; reason: string | null; created_at: string; resolved_at: string | null; resolution: string | null; refund_verified_at: string | null;
  orders: { order_number: string; total: number; payment_status: string; customers: { full_name: string; phone: string } | null } | null;
};
export async function listMercadoPagoReviews(): Promise<MercadoPagoReview[]> {
  await requireAdminActionSession();
  const { data, error } = await getSupabaseAdminClient().from("checkout_mercadopago_payments")
    .select("provider_payment_id,order_id,review_kind,price_mode,method,installments,amount,reason,created_at,resolved_at,resolution,refund_verified_at,orders(order_number,total,payment_status,customers(full_name,phone))")
    .eq("status", "review").order("resolved_at", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("No se pudieron leer los pagos de Mercado Pago a revisar.");
  return (data ?? []) as unknown as MercadoPagoReview[];
}

/** Owner request 02/12/2026: dispatch (with the carrier code for shipping orders) and delivery of paid web orders. */
export async function recordCheckoutShipment(orderId:string,event:string,trackingCode:string) {
 const admin=await requireAdminActionSession();
 const code=trackingCode.trim()?normalizeTrackingCode(trackingCode):null;
 if(!isUuid(orderId)||(event!=="dispatched"&&event!=="delivered")||(trackingCode.trim()&&!code))throw new Error("Datos de envío inválidos.");
 const r=await getSupabaseAdminClient().rpc("record_checkout_shipment",{p_order_id:orderId,p_admin_id:admin.id,p_event:event,p_tracking_code:code});
 if(r.error)throw new Error(String(r.error.message??""));
}
