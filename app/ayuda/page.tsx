import Link from "next/link";
import { CatalogFrame, catalogStyles } from "@/components/catalog/catalog-frame";
import { HelpQuestions, type HelpQuestion } from "@/components/help-questions";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { brand, brandLinks } from "@/lib/brand";
import { freeShippingText } from "@/lib/checkout/free-shipping";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata({
  path: "/ayuda",
  title: "Preguntas frecuentes",
  description: "Cómo pagar con Mercado Pago en un pago o en cuotas, retirar tu compra en San Francisco (Córdoba) o recibirla con envío a todo el país.",
});

// The ids are shared as links (/ayuda#envios): do not rename them.
const questions: HelpQuestion[] = [
  // Owner, 10/12 (#188): online payment is Mercado Pago; transfer is agreed by WhatsApp, at the cash price.
  { id: "pago", question: "¿Cómo pago mi compra?", answer: "Con Mercado Pago: en un pago, con dinero en cuenta o cualquier tarjeta, al precio de contado; o en 2 o 3 cuotas con tarjeta de crédito, al precio de lista. También por transferencia, al precio de contado: elegila en el checkout y la coordinamos por WhatsApp. Antes de pagar ves el total final, con el envío." },
  { id: "acreditacion", question: "¿Cómo sé que mi pago se acreditó?", answer: "Cuando Mercado Pago acredita el pago, tu pedido queda confirmado y la pantalla muestra «Pago confirmado» con tu número de pedido. Si ya pagaste y todavía no lo ves, esperá unos segundos. No hace falta enviar comprobante." },
  { id: "retiro", question: "¿Cuándo puedo retirar mi compra?", answer: `${brand.delivery.pickup} Estamos en ${brand.location.streetAddress}, ${brand.location.addressLocality}: ${brand.hours.toLowerCase()}. El turno lo pedís en la portada, en «Agendá tu visita».` },
  { id: "envios", question: "¿Hacen envíos a todo el país?", answer: `Sí, por Andreani, a tu domicilio. En cada producto podés calcular el costo con tu código postal y en el checkout ves el total con envío antes de pagar. ${freeShippingText} ${brand.delivery.branch}` },
  { id: "plazos", question: "¿Cuándo sale y cuándo llega mi envío?", answer: `${brand.delivery.dispatch} ${brand.delivery.transit}` },
  { id: "seguimiento", question: "¿Cómo sigo mi envío?", answer: `${brand.delivery.tracking} También lo ves en la página de tu pedido.` },
  { id: "buscar", question: "¿Cómo encuentro un producto?", answer: "Usá la búsqueda por nombre o marca, o explorá Perfumes, Mates y Accesorios. En cada catálogo podés elegir las categorías y preferencias disponibles." },
  { id: "carrito", question: "¿Cómo agrego productos a mi compra?", answer: "Abrí el producto o elegí Agregar al carrito desde el catálogo. En el carrito podés revisar los productos, modificar cantidades y continuar con los datos de tu compra." },
  { id: "agotados", question: "¿Qué hago si un producto está agotado?", answer: "Usá Consultar disponibilidad o Sin stock: consultar para preguntarnos por WhatsApp." },
];

export default function HelpPage() {
  return (
    <CatalogFrame>
      <section className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
        <h1 className={`${catalogStyles.title} text-3xl sm:text-4xl`}>Preguntas frecuentes</h1>
        <p className={`${catalogStyles.lead} mt-3 text-sm leading-6`}>Lo que necesitás saber para pagar, recibir tu compra o elegir un regalo.</p>
        <p className="mt-4 text-sm leading-6">Retirá en <a href={brandLinks.maps} target="_blank" rel="noopener noreferrer" className="underline">{brand.address}<span className="sr-only"> · Ver mapa, abre una pestaña nueva</span></a>. {brand.hours}. {brand.delivery.pickup}</p>
        <HelpQuestions items={questions} />
        <section aria-labelledby="more-help-title" className={`${catalogStyles.panel} mt-8 rounded-2xl p-5`}>
          <h2 id="more-help-title" className={`${catalogStyles.subtitle} text-xl`}>¿Otra duda o buscás un regalo?</h2>
          <p className={`${catalogStyles.lead} mt-3 text-sm leading-6`}>Escribinos y te ayudamos a elegir, o mirá por tu cuenta.</p>
          <div className="mt-4 grid gap-3 sm:flex sm:flex-wrap">
            <a href={buildWhatsAppUrl("Hola SFSTORE, tengo una consulta antes de comprar.")} target="_blank" rel="noopener noreferrer" className={`${catalogStyles.primary} inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold`}>Consultar por WhatsApp<span className="sr-only"> (se abre en una pestaña nueva)</span></a>
            <Link href="/perfumes" className={`${catalogStyles.contact} inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold`}>Explorar Perfumes</Link>
            <Link href="/mates" className={`${catalogStyles.contact} inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold`}>Explorar Mates</Link>
          </div>
        </section>
        {/* CC BY 4.0 credit for the postal code table of the shipping quoter (lib/checkout/postal-codes-ar.json). */}
        <p className="mt-6 text-xs text-[var(--boutique-muted,#45576A)]">Códigos postales: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">GeoNames</a> (CC BY 4.0).</p>
      </section>
    </CatalogFrame>
  );
}
