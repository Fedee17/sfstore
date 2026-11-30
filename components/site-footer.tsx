"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { brand, brandLinks } from "@/lib/brand";
import { CONSUMER_COMPLAINTS_URL } from "@/lib/legal/consumer";

const link = "inline-flex min-h-11 items-center underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fffcf6]";

/** Public footer: store data plus the links Argentine consumer law requires on every page of an online store. */
export function SiteFooter() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return (
    <footer className="mt-auto bg-[#303919] text-[#fffcf6]">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 pb-28 pt-10 text-sm sm:grid-cols-[1.2fr_1fr_1.2fr] sm:px-8">
        <section aria-labelledby="footer-store">
          <h2 id="footer-store" className="text-base font-semibold">{brand.name}</h2>
          <p className="mt-2 leading-6 text-[#fffcf6]/85">
            <a href={brandLinks.maps} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">{brand.address}<span className="sr-only"> (abre el mapa en una pestaña nueva)</span></a>
            <br />{brand.hours}
          </p>
        </section>
        <nav aria-label="Ayuda y contacto">
          <h2 className="text-base font-semibold">Ayuda y contacto</h2>
          <ul className="mt-1 grid">
            <li><Link href="/ayuda" className={link}>Preguntas frecuentes</Link></li>
            <li><a href={brandLinks.whatsapp} target="_blank" rel="noopener noreferrer" className={link}>WhatsApp<span className="sr-only"> (abre una pestaña nueva)</span></a></li>
            <li><a href={brandLinks.instagram} target="_blank" rel="noopener noreferrer" className={link}>Instagram @{brand.instagram}<span className="sr-only"> (abre una pestaña nueva)</span></a></li>
          </ul>
        </nav>
        <section aria-labelledby="footer-consumer">
          <h2 id="footer-consumer" className="text-base font-semibold">Tus derechos</h2>
          <Link href="/arrepentimiento" className="mt-3 inline-flex min-h-12 items-center rounded-full bg-[#fffcf6] px-5 text-base font-semibold text-[#303919] hover:bg-[#eee9d9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fffcf6]">Botón de arrepentimiento</Link>
          <p className="mt-4 leading-6">
            Defensa de las y los Consumidores. Para reclamos.{" "}
            <a href={CONSUMER_COMPLAINTS_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">Ingrese aquí<span className="sr-only"> (sitio oficial, abre una pestaña nueva)</span></a>
          </p>
        </section>
      </div>
    </footer>
  );
}
