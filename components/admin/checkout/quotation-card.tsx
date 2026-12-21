import Link from "next/link";
import { adminUi } from "@/components/admin/admin-ui";
import { ShippingQuotationForm } from "@/components/admin/checkout-manual-forms";
import { Facts } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { quotePanelId, type CheckoutQuotation } from "@/lib/admin/checkout-inbox";
import { checkoutDate, checkoutMoney, checkoutQuoteNotice } from "@/lib/admin/checkout-presentation";

export function CheckoutQuotationPanel({ quote, now }: { quote: CheckoutQuotation; now: string }) {
  const { customer, shipping } = quote.request;
  const requested = quote.status === "requested";
  const notice = checkoutQuoteNotice(quote, now);
  return <SidePanel id={quotePanelId(quote.id)} title={`${requested ? "Poner precio al envío" : "Cotización"}: ${customer.fullName}`} subtitle={`${checkoutDate(quote.created_at)}, ${quote.accepted_order_id ? "pedido creado" : "sin pedido ni reserva"}`}>
    <article className="grid gap-5">
      <ul className="grid gap-1 text-lg font-semibold">{quote.items.map(item => <li key={item.productId}>{item.quantity} × {item.name}</li>)}</ul>
      <p className="wrap-anywhere">{shipping.address}<br />{shipping.city}, {shipping.province}, CP {shipping.postalCode}</p>
      {requested ? <ShippingQuotationForm quoteId={quote.id} /> : <p className={adminUi.note}>{quote.accepted_order_id ? "El comprador la aceptó." : quote.valid_until && Date.parse(quote.valid_until) <= Date.parse(now) ? "Venció sin que el comprador la aceptara." : "Falta que el comprador la acepte."}</p>}
      {notice?.whatsappUrl ? <Link href={notice.whatsappUrl} prefetch={false} target="_blank" rel="noopener noreferrer" className={adminUi.primary}>Avisar el total por WhatsApp</Link> : notice?.phoneIssue ? <p className={adminUi.note}>{notice.phoneIssue}</p> : null}
      <Facts rows={[["Teléfono", customer.phone], ...(requested ? [] : [["Envío", checkoutMoney(quote.shipping_fee)], ["Total", checkoutMoney(quote.quoted_total)], ["Válida hasta", checkoutDate(quote.valid_until)]] as [string, string][])]} />
    </article>
  </SidePanel>;
}
