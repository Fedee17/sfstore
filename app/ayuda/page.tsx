import Link from "next/link";
import { CatalogFrame, catalogStyles } from "@/components/catalog/catalog-frame";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { brand, brandLinks } from "@/lib/brand";
import { freeShippingText } from "@/lib/checkout/free-shipping";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata({
  path: "/ayuda",
  title: "Preguntas frecuentes",
  description: "Cómo pagar con Mercado Pago en un pago o en cuotas, retirar tu compra en San Francisco (Córdoba) o recibirla con envío a todo el país.",
});

export default function HelpPage() {
  return (
    <CatalogFrame>
      <section className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
        <h1 className={`${catalogStyles.title} text-3xl sm:text-4xl`}>Preguntas frecuentes</h1>
        <p className={`${catalogStyles.lead} mt-3 text-sm leading-6`}>Lo que necesitás saber para pagar, recibir tu compra o elegir un regalo.</p>
        <p className="mt-4 text-sm leading-6">Retirá en <a href={brandLinks.maps} target="_blank" rel="noopener noreferrer" className="underline">{brand.address}<span className="sr-only"> · Ver mapa, abre una pestaña nueva</span></a>. {brand.hours}. {brand.delivery.pickup}</p>
        <div className="mt-8 grid gap-4">
          {[
            // Owner, 10/12 (#188): online payment is Mercado Pago; transfer is agreed by WhatsApp, at the cash price.
            ["¿Cómo pago mi compra?", "Pagás online con Mercado Pago. En un pago, con dinero en cuenta o cualquier tarjeta, accedés al precio de contado, inferior al de lista. Con tarjeta de crédito también podés pagar en 2 o 3 cuotas, al precio de lista. Si preferís transferencia, elegila en el checkout: nos mandás el pedido por WhatsApp y te pasamos los datos, al precio de contado. Antes de pagar revisás el total definitivo del pedido, incluido el envío si corresponde."],
            ["¿Cómo sé que mi pago se acreditó?", "Cuando Mercado Pago acredita el pago, tu pedido queda confirmado y la pantalla muestra «Pago confirmado» con tu número de pedido. Si ya pagaste y todavía no lo ves, esperá unos segundos. No hace falta enviar comprobante."],
            ["¿Cuándo puedo retirar mi compra?", `${brand.delivery.pickup} Estamos en ${brand.location.streetAddress}, ${brand.location.addressLocality}: ${brand.hours.toLowerCase()}. El turno lo pedís en la portada, en «Agendá tu visita».`],
            ["¿Hacen envíos a todo el país?", `Sí, por Andreani, a tu domicilio. En cada producto podés calcular el costo con tu código postal y en el checkout ves el total con envío antes de pagar. ${freeShippingText} ${brand.delivery.branch}`],
            ["¿Cuándo sale y cuándo llega mi envío?", `${brand.delivery.dispatch} ${brand.delivery.transit}`],
            ["¿Cómo sigo mi envío?", `${brand.delivery.tracking} También lo ves en la página de tu pedido.`],
            ["¿Cómo encuentro un producto?", "Usá la búsqueda por nombre o marca, o explorá Perfumes, Mates y Accesorios. En cada catálogo podés elegir las categorías y preferencias disponibles."],
            ["¿Cómo agrego productos a mi compra?", "Abrí el producto o elegí Agregar al carrito desde el catálogo. En el carrito podés revisar los productos, modificar cantidades y continuar con los datos de tu compra."],
            ["¿Qué hago si un producto está agotado?", "Usá Consultar disponibilidad o Sin stock: consultar para preguntarnos por WhatsApp."],
          ].map(([question, answer]) => (
            <details key={question} className={`${catalogStyles.panel} rounded-2xl p-5`}>
              <summary className={`${catalogStyles.heading} ${catalogStyles.question} min-h-11 cursor-pointer rounded-lg py-2 font-semibold`}>{question}</summary>
              <p className={`${catalogStyles.lead} mt-3 text-sm leading-6`}>{answer}</p>
            </details>
          ))}
        </div>
        <section aria-labelledby="gift-help-title" className={`${catalogStyles.panel} mt-8 rounded-2xl p-5`}>
          <h2 id="gift-help-title" className={`${catalogStyles.subtitle} text-xl`}>¿Buscás un regalo?</h2>
          <p className={`${catalogStyles.lead} mt-3 text-sm leading-6`}>Explorá opciones por tu cuenta o pedinos ayuda para elegir.</p>
          <div className="mt-4 grid gap-3 sm:flex sm:flex-wrap">
            <Link href="/perfumes" className={`${catalogStyles.contact} inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold`}>Explorar Perfumes</Link>
            <Link href="/mates" className={`${catalogStyles.contact} inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold`}>Explorar Mates</Link>
            <a href={buildWhatsAppUrl("Hola SFSTORE, quiero armar un regalo y necesito ayuda para elegir.")} target="_blank" rel="noopener noreferrer" className={`${catalogStyles.primary} inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold`}>Consultar regalos<span className="sr-only"> por WhatsApp, abre una pestaña nueva</span></a>
          </div>
        </section>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/buscar" className={`${catalogStyles.primary} inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold`}>Explorar productos</Link>
          <a href={buildWhatsAppUrl("Hola SFSTORE, tengo una consulta antes de comprar.")} target="_blank" rel="noopener noreferrer" className={`${catalogStyles.contact} inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold`}>Consultar por WhatsApp</a>
        </div>
        {/* CC BY 4.0 credit for the postal code table of the shipping quoter (lib/checkout/postal-codes-ar.json). */}
        <p className="mt-6 text-xs text-[var(--boutique-muted,#45576A)]">Códigos postales: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">GeoNames</a> (CC BY 4.0).</p>
      </section>
    </CatalogFrame>
  );
}
