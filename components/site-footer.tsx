"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { brand, brandLinks } from "@/lib/brand";
import { CONSUMER_COMPLAINTS_URL } from "@/lib/legal/consumer";
import styles from "./site-footer.module.css";
import { SeasonSparks } from "./season-sparks";
import { NewYearFireworks } from "./new-year-fireworks";

/** Element the measurement preferences line renders into, as the footer's last row. */
export const CONSENT_SLOT_ID = "site-footer-consent";

/** Public footer: store data plus the links Argentine consumer law requires on every page of an online store. */
export function SiteFooter() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return (
    <>
    {/* Christmas (owner decisions 14/12): greetings band until the 26th (app/navidad.css). */}
    <div className="xmas-only xmas-footer">
      <SeasonSparks count={14} />
      <strong>Felices fiestas</strong>
      Gracias por elegirnos este año. Te esperamos en el local: {brand.hours.toLowerCase()}.
    </div>
    {/* New Year (mockup approved 17/12): toast band with tinsel and fireworks from the 27th until 1/1 (app/anio-nuevo.css). */}
    <div className="ny-only ny-footer">
      <NewYearFireworks />
      <SeasonSparks count={14} />
      <strong>¡Feliz 2027!</strong>
      <p>Gracias por elegirnos en 2026. Brindamos por un año lleno de aromas y buenos mates.</p>
    </div>
    <footer data-storefront-chrome="" className={styles.footer}>
      <div className={styles.columns}>
        <section aria-labelledby="footer-store">
          {/* Owner request 10/12: logo and a line on what the store sells, above the address. */}
          <div className={styles.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-sfstore-header.webp" alt="" width={48} height={48} className={styles.logo} />
            <div>
              <h2 id="footer-store" className={styles.brandName}>{brand.name}</h2>
              <p className={styles.muted}>Perfumes árabes, mates y regalos en San Francisco, Córdoba. Envíos con Andreani a todo el país.</p>
              {/* Owner report 10/12: address and hours aligned with the line above, not under the logo. */}
              <p className={`${styles.muted} mt-3`}>
                <a href={brandLinks.maps} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">{brand.address}<span className="sr-only"> (abre el mapa en una pestaña nueva)</span></a>
                <br />{brand.hours}
              </p>
            </div>
          </div>
        </section>
        <nav aria-label="Catálogo">
          <h2 className={styles.heading}>Catálogo</h2>
          <ul className={styles.catalog}>
            <li><Link href="/perfumes" className={styles.link}>Perfumes</Link></li>
            <li><Link href="/mates" className={styles.link}>Mates</Link></li>
            <li><Link href="/accesorios" className={styles.link}>Accesorios</Link></li>
          </ul>
        </nav>
        <nav aria-label="Ayuda y contacto">
          <h2 className={styles.heading}>Ayuda y contacto</h2>
          <ul className="grid">
            <li><Link href={brandLinks.visits} className={styles.link}>Agendar una visita</Link></li>
            <li><Link href="/ayuda" className={styles.link}>Preguntas frecuentes</Link></li>
            <li><a href={brandLinks.whatsapp} target="_blank" rel="noopener noreferrer" className={styles.link}>WhatsApp<span className="sr-only"> (abre una pestaña nueva)</span></a></li>
            <li><a href={brandLinks.instagram} target="_blank" rel="noopener noreferrer" className={styles.link}>Instagram @{brand.instagram}<span className="sr-only"> (abre una pestaña nueva)</span></a></li>
          </ul>
        </nav>
        <section aria-labelledby="footer-consumer">
          <h2 id="footer-consumer" className={styles.heading}>Tus derechos</h2>
          <Link href="/arrepentimiento" className={styles.withdrawal}>Botón de arrepentimiento</Link>
          <p className={`${styles.muted} mt-4`}>
            Defensa de las y los Consumidores. Para reclamos.{" "}
            <a href={CONSUMER_COMPLAINTS_URL} target="_blank" rel="noopener noreferrer" className="py-3 font-semibold underline underline-offset-4">Ingrese aquí<span className="sr-only"> (sitio oficial, abre una pestaña nueva)</span></a>
          </p>
        </section>
      </div>
      <div className={styles.legal}>
        <div className={styles.legalRow}>
          <span>© {brand.name}</span>
          <div id={CONSENT_SLOT_ID} />
        </div>
      </div>
    </footer>
    </>
  );
}
