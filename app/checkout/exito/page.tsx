import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { TransferAlias } from "@/components/transfer-alias";
import { getBuyerCheckoutReceipt } from "@/services/checkout-buyer-receipt";
import { CheckoutPaymentReportForm } from "@/components/checkout-payment-report-form";
import { MercadoPagoPayment } from "@/components/mercadopago-payment";
import { CheckoutBuyAgain } from "@/components/checkout-buy-again";
import { isUuid } from "@/lib/checkout/contract";
import { CheckoutPaidThanks } from "@/components/checkout-paid-thanks";
import { CheckoutFollowUp } from "@/components/checkout-follow-up";
import { CheckoutComboOffer } from "@/components/checkout-combo-offer";
import { perfumeCardNotes } from "@/lib/catalog/perfume-card-notes";
import { CatalogFrame } from "@/components/catalog/catalog-frame";
import { brand, brandLinks } from "@/lib/brand";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { formatExactPesos } from "@/lib/web-transfer-pricing";
import { formatReservationDeadline } from "@/lib/checkout/reservation-deadline";
import styles from "../checkout.module.css";
export const metadata: Metadata = { title: "Tu pedido" };
type Receipt = NonNullable<Awaited<ReturnType<typeof getBuyerCheckoutReceipt>>>;
// Owner request 20/11: same boutique frame as the cart, delivery step and checkout.
const frame=(children:ReactNode)=><CatalogFrame><div className="mx-auto max-w-6xl px-5 py-6 sm:px-8"><section className={styles.receipt}>{children}</section></div></CatalogFrame>;
const receiptLines=(order:Receipt)=><ul className={styles.receiptLines} aria-label="Productos del pedido">{(order.lines??[]).map(line=><li key={line.id}><strong>{line.product_name}</strong><span> · {line.quantity} {line.quantity === 1 ? "unidad" : "unidades"} · </span><span className={styles.receiptPrice}>{formatExactPesos(Number(line.subtotal))}</span></li>)}{order.destination?<li><strong>Envío{order.shipping_carrier?` por ${order.shipping_carrier}`:""}</strong><span> · {order.destination.address} · </span><span className={styles.receiptPrice}>{order.destination.cost>0?formatExactPesos(order.destination.cost):"Gratis"}</span></li>:null}</ul>;
const comboNote=(order:Receipt)=>(order.lines??[]).some(line=>line.combo_group)?<p className={styles.muted}>Los conjuntos se muestran desglosados en sus componentes. Sus importes suman el precio especial del combo; no se agrega otro descuento sobre esas líneas.</p>:null;
const pickupInfo=(order:Receipt)=>order.shipping_method==="pickup"?<div className={styles.muted}><p>Retiro en el local sin cargo. {brand.delivery.pickup}</p><p>{brand.address}. {brand.hours}.</p><Link href={brandLinks.visits} className="inline-flex min-h-11 items-center underline">Pedir un turno</Link></div>:null;
// Paid receipts only (approved «Pago confirmado» mockup, 02/12/2026): order follow-up and the 24 h «Combinalo con» offer.
const followUp=(order:Receipt)=><CheckoutFollowUp pickup={order.shipping_method==="pickup"} carrier={order.shipping_carrier} paidAt={order.paid_at} shipment={order.shipment}/>;
const comboOffer=(order:Receipt)=>order.offer?<CheckoutComboOffer expiresAt={order.offer.expiresAt} offers={order.offer.items.map(item=>({offerId:item.id,product:item.product,notes:perfumeCardNotes(item.product)}))}/>:null;
const orderWhatsApp=(orderNumber:string,className:string)=><a className={className} href={buildWhatsAppUrl(`Hola SFSTORE, tengo una consulta sobre el pedido ${orderNumber}.`)} target="_blank" rel="noopener noreferrer">Consultar por WhatsApp<span className="sr-only"> (se abre en una pestaña nueva)</span></a>;
type ReturnQuery = {order?:string;status?:string|string[];collection_status?:string|string[]};
export default async function CheckoutSuccessPage({searchParams}:{searchParams:Promise<ReturnQuery>}) {
 const query=await searchParams;
 const order=await getBuyerCheckoutReceipt(query.order??"");
 if(order?.payment_method==="mercadopago") return mercadoPagoReceipt(order,[query.status,query.collection_status].flat().includes("approved"));
 // Another browser, or a lost session: the order exists but only its own buyer session can read it.
 if(!order&&isUuid(query.order)) return frame(<div className={`${styles.panel} ${styles.empty}`}><h1>No podemos mostrar tu pedido acá</h1><p>Los pedidos se ven en el navegador donde compraste. Si ya pagaste, no pagues de nuevo: abrilo ahí o escribinos y lo revisamos.</p><div>{orderWhatsApp(`SF-${query.order}`,styles.primary)}</div></div>);
 if(!order||order.payment_method!=="transfer") return frame(<div className={`${styles.panel} ${styles.empty}`}><h1>Revisá el estado de tu pedido</h1><p>No hay un pedido autorizado para mostrar. No realices una transferencia sin confirmar su estado con la tienda.</p><div><a href={buildWhatsAppUrl("Hola SFSTORE, tengo un pedido y no veo los datos de pago. ¿Me ayudan?")} target="_blank" rel="noopener noreferrer" className={styles.primary}>Consultar por WhatsApp<span className="sr-only"> (se abre en una pestaña nueva)</span></a><Link href="/carrito" className={styles.secondary}>Volver al carrito</Link></div></div>);
 const paid=order.payment_status==="paid";const reported=order.report?.status==="pending";
 const awaitingAccreditation=order.state==="confirmed"&&!paid;
 const closed=["expired","cancelled"].includes(order.state)||(order.expired&&!reported&&!paid);
 const title=reported?"Pago informado, pendiente de verificación":awaitingAccreditation?"Pedido pendiente de acreditación":closed?"Reserva finalizada":"Esperando transferencia";
 const panel=<div className={styles.panel}><div><h2>Número de pedido</h2><p className={styles.orderNumber}>{order.order_number}</p></div><p>Total exacto: {formatExactPesos(order.total)}. Incluye el precio de contado de los productos.</p>
 {receiptLines(order)}
 {comboNote(order)}</div>;
 if(paid) return frame(<CheckoutPaidThanks firstName={order.first_name} orderNumber={order.order_number} message="La tienda verificó la acreditación completa de tu transferencia y tu pedido quedó confirmado." paidWith={<>Total pagado por transferencia: <span className={styles.receiptPrice}>{formatExactPesos(order.total)}</span>.</>} pickup={pickupInfo(order)} followUp={followUp(order)} offer={comboOffer(order)}>{receiptLines(order)}{comboNote(order)}</CheckoutPaidThanks>);
 return frame(<><h1>{title}</h1>
 {panel}
 {reported?<p className={styles.info}>El comprobante no constituye acreditación. Conservamos la reserva hasta la revisión administrativa; no vuelvas a transferir este importe.</p>:closed?<p className={styles.info}>No transfieras para este pedido. {order.report?.rejection_reason?`Motivo del rechazo: ${order.report.rejection_reason}`:"El plazo de la reserva finalizó."} Consultá al local antes de preparar otro pedido.</p>:<div className={`${styles.panel} ${styles.payment}`}>
 <p>Tenés 24 horas desde que se creó el pedido para transferir el 100% del total e informar el pago en esta pantalla con comprobante. No se admiten señas ni pagos parciales.</p><p>Plazo para realizar e informar el pago: {formatReservationDeadline(order.expiresAt)}.</p>
 <dl className={styles.amount}><dt>Total a transferir</dt><dd>{formatExactPesos(order.total)}</dd></dl><TransferAlias />
 <CheckoutPaymentReportForm orderId={order.id} operationKey={order.report?.operation_key}/></div>}
 {order.report&&order.report.status!=="uploading"?<a className={styles.back} href={`/api/checkout/payment-proof/${order.id}`}>Consultar comprobante privado</a>:null}
 {pickupInfo(order)}<div className={styles.muted}><p className="mt-3">Guardá esta ventana y el número de pedido para el seguimiento. Un mensaje por WhatsApp no reemplaza el aviso de pago en esta pantalla.</p><p className="mt-3">{orderWhatsApp(order.order_number,styles.back)}</p></div><Link href="/carrito" className={styles.back}>Volver al carrito</Link></>);
}

// Mercado Pago orders (26/11/2026): the status comes from the database (webhook or card payment confirmation). An
// approved return in the URL never counts as paid: it only stops offering a second payment while the confirmation arrives.
function mercadoPagoReceipt(order: Receipt, returnedApproved: boolean) {
 const paid=order.payment_status==="paid";const closed=["expired","cancelled"].includes(order.state)||(order.expired&&!paid);
 const installments=order.price_mode==="financiado";
 const panel=<div className={styles.panel}><div><h2>Número de pedido</h2><p className={styles.orderNumber}>{order.order_number}</p></div>
 <p>Total {installments?"en cuotas (precio de lista)":"en un pago (precio de contado)"}: {formatExactPesos(order.total)}.</p>
 {receiptLines(order)}</div>;
 if(paid) return frame(<CheckoutPaidThanks firstName={order.first_name} orderNumber={order.order_number} message={`Mercado Pago acreditó tu pago y tu pedido quedó confirmado.${order.shipping_method==="pickup"||order.shipment?.dispatched_at?"":" Ya lo estamos preparando."}`} paidWith={<>Total pagado {installments?"en cuotas":"en un pago"} con Mercado Pago: <span className={styles.receiptPrice}>{formatExactPesos(order.total)}</span>.</>} pickup={pickupInfo(order)} followUp={followUp(order)} offer={comboOffer(order)}>{receiptLines(order)}</CheckoutPaidThanks>);
 if(closed) return frame(<><h1>{order.state==="cancelled"?"Pedido cancelado":"Tu reserva venció"}</h1>
 <div className={styles.panel}><p>{order.state==="cancelled"?"Este pedido ya no se puede pagar.":"El plazo para pagar terminó y liberamos los productos."} Si llegaste a pagar, escribinos: revisamos cada pago.</p>
 <CheckoutBuyAgain orderId={order.id}/>{orderWhatsApp(order.order_number,styles.secondary)}</div>
 {panel}</>);
 return frame(<><h1>{returnedApproved?"Estamos confirmando tu pago":installments?"Completá el pago":"Todavía no recibimos tu pago"}</h1>
 <div className={styles.panel}><MercadoPagoPayment orderId={order.id} mode={installments?"financiado":"contado"} total={order.total} confirming={returnedApproved}/>
 {returnedApproved?null:<p>{installments?"Pagá con tarjeta de crédito en 2 o 3 cuotas.":"Pagá con dinero en cuenta o cualquier tarjeta en un pago."} Te reservamos los productos hasta el {formatReservationDeadline(order.expiresAt)}.</p>}</div>
 {panel}
 {orderWhatsApp(order.order_number,styles.secondary)}</>);
}
