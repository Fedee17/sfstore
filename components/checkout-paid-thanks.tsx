import type { ReactNode } from "react";
import { brand, brandLinks } from "@/lib/brand";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import styles from "@/app/checkout/checkout.module.css";

// Paid receipt (owner request 02/12, approved «Pago confirmado» mockup): check mark, thanks by first name, the order
// card (number, lines given as children, how it was paid), the pickup card when it applies, «Seguí tu envío», the
// «Combinalo con» offer and stacked WhatsApp and Instagram buttons. Shared by transfer and Mercado Pago receipts.
type Props = { firstName: string | null; orderNumber: string; message: string; paidWith: ReactNode; pickup?: ReactNode; followUp?: ReactNode; offer?: ReactNode; children: ReactNode };

export function CheckoutPaidThanks({ firstName, orderNumber, message, paidWith, pickup, followUp, offer, children }: Props) {
  return <div className={styles.paid}>
    <header className={styles.paidHead}>
      <span className={styles.paidMark} aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      <h1>¡Gracias por tu compra{firstName ? `, ${firstName}` : ""}!</h1>
      <p>{message}</p>
    </header>
    <section className={styles.paidCard} aria-label="Tu pedido">
      <p className={styles.paidEyebrow}>Número de pedido</p>
      <p className={styles.paidNumber}>{orderNumber}</p>
      {children}
      <p className={styles.paidTotal}>{paidWith}</p>
      <p>Para volver a verlo, abrí esta página en este mismo navegador.</p>
    </section>
    {pickup ? <section className={styles.paidCard} aria-label="Retiro en el local">{pickup}</section> : null}
    {followUp}
    {offer}
    <nav className={styles.paidContact} aria-label="Contacto">
      <a className={styles.paidWhatsApp} href={buildWhatsAppUrl(`Hola SFSTORE, tengo una consulta sobre el pedido ${orderNumber}.`)} target="_blank" rel="noopener noreferrer">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.5-4.3a8.5 8.5 0 1 1 15.5-4.6z"/></svg>
        Escribinos por WhatsApp<span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
      <a className={styles.paidInstagram} href={brandLinks.instagram} target="_blank" rel="noopener noreferrer">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6"/></svg>
        Seguinos en Instagram @{brand.instagram}<span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
    </nav>
  </div>;
}
