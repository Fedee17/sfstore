import type { ReactNode } from "react";
import { brand, brandLinks } from "@/lib/brand";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import styles from "@/app/checkout/checkout.module.css";

// Paid receipt (owner request 02/12): thanks the buyer by first name, keeps the order details given as children and
// offers WhatsApp (with the order number already written) and Instagram. Shared by transfer and Mercado Pago receipts.
type Props = { firstName: string | null; orderNumber: string; message: string; children: ReactNode };

export function CheckoutPaidThanks({ firstName, orderNumber, message, children }: Props) {
  return <>
    <h1>¡Gracias por tu compra{firstName ? `, ${firstName}` : ""}!</h1>
    <p className={styles.info}>{message}</p>
    {children}
    <div className="grid gap-3 sm:grid-cols-2">
      <a className={styles.primary} href={buildWhatsAppUrl(`Hola SFSTORE, tengo una consulta sobre el pedido ${orderNumber}.`)} target="_blank" rel="noopener noreferrer">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.5-4.3a8.5 8.5 0 1 1 15.5-4.6z"/></svg>
        Escribinos por WhatsApp<span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
      <a className={styles.secondary} href={brandLinks.instagram} target="_blank" rel="noopener noreferrer">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6"/></svg>
        Seguinos en Instagram @{brand.instagram}<span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
    </div>
  </>;
}
