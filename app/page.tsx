import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { cache, Suspense, type CSSProperties } from "react";
import { HomeProductCarousel } from "./home-product-card";
import { HomeHeroSlider } from "@/components/home-hero-slider";
import { getHomeSlides } from "@/services/home-banners";
import { SiteHeader } from "@/components/site-header";
import { getHomeCardPricing } from "@/lib/catalog/home-card-presentation";
import { getHomeCollections, getHomeFeaturedProducts, getHomeEligibleProducts, getHomeGiftFromPrices, getHomeScentGroups, getHomeSetOptions, homeFeaturedRanking, sortFeaturedForDisplay } from "@/lib/catalog/home-selection";
import { getHomeReels } from "@/services/instagram";
import { getFreeShowroomDays } from "@/services/showroom";
import { getHomeFeaturedOrder } from "@/services/home-featured-order";
import { getMostViewedProductIds } from "@/services/product-views";
import { withPerfumeCardNotes } from "@/lib/catalog/perfume-card-notes";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { formatWebPrice } from "@/lib/web-transfer-pricing";
import { FREE_SHIPPING_FROM } from "@/lib/checkout/free-shipping";
import { getPublicCatalog } from "@/services/cached-public-catalog";
import { RitualMatero } from "./ritual-matero";
import { HomeReels } from "./home-reels";
import { HomeVisits } from "./home-visits";
import { HomeSetBuilder } from "./home-set-builder";
import { availableFirst } from "@/lib/catalog/availability-order";
import { buildLocalBusinessJsonLd, serializeJsonLd } from "@/lib/seo/local-business";
import { christmasPhase } from "@/lib/seasonal/christmas";
import { newYearPhase } from "@/lib/seasonal/new-year";
import surface from "@/components/storefront-surface.module.css";
import categoryStyles from "./home-category.module.css";
import featuredStyles from "./home-featured.module.css";
import sections from "./home-sections.module.css";

export const metadata: Metadata = pageMetadata({
  path: "/",
  // The root page does not get the layout's title template: the brand goes in explicitly.
  title: { absolute: "SFSTORE Importados · Perfumes árabes, mates y regalos" },
  socialTitle: "Perfumes árabes, mates y regalos",
  description: "Elegí perfumes árabes, mates, termos y regalos con ayuda personalizada. Comprá online o consultá por WhatsApp.",
});

const benefits = [
  {
    // Owner decision 10/12 (option C): the benefit names the free shipping threshold.
    title: `Envío gratis desde ${formatWebPrice(FREE_SHIPPING_FROM)}`,
    description: "Con Andreani a todo el país",
    icon: "shipping",
  },
  {
    title: "Pagá con Mercado Pago",
    description: "Precio de contado en 1 pago con cualquier tarjeta",
    icon: "payment",
  },
  {
    title: "Comprá con seguridad",
    description: "Tus datos siempre protegidos",
    icon: "security",
  },
] as const;

function BenefitIcon({ type }: { type: (typeof benefits)[number]["icon"] }) {
  if (type === "shipping") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M3 7h11v9H3z" />
        <path d="M14 10h3l3 3v3h-6z" />
        <path d="M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
      </svg>
    );
  }

  if (type === "payment") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
        <path d="M2 10h20M6 15h4" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 3 5 6v5c0 4.5 2.9 8.4 7 10 4.1-1.6 7-5.5 7-10V6z" />
      <path d="m9 12 2 2 4-5" />
    </svg>
  );
}

function BenefitCard({ benefit }: { benefit: (typeof benefits)[number] }) {
  return (
    <article className={`${sections.panel} flex min-w-0 gap-3 rounded-2xl p-3`}>
      <div className={`${sections.icon} flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl`}>
        <BenefitIcon type={benefit.icon} />
      </div>
      <div className="min-w-0">
        <h3 className={`${sections.heading} break-words text-base font-semibold`}>
          {benefit.title}
        </h3>
        <p className={`${sections.text} mt-1 break-words text-xs leading-5`}>
          {benefit.description}
        </p>
      </div>
    </article>
  );
}

// «Elegí un regalo a tu manera» (owner decision 10/12): the boutique mockup's three cards, each with its themed scene
// (`image`, 960 and 1600 px wide) and the lowest cash price of what it leads to. `focus` frames the 2:1 scene on its
// products inside the 4:3 photo (owner feedback 14/12: they sat off to one side).
const giftWays = [
  { key: "perfumes", href: "/perfumes", title: "Un perfume", lead: "Para alguien que ya sabés cómo le gusta oler.", image: "regalo-perfumes", focus: "92% center" },
  { key: "mates", href: "/mates", title: "Un mate", lead: "Para el que toma todos los días o recién arranca.", image: "regalo-mates", focus: "92% center" },
  { key: "detalles", href: "/mates?categoria=bombillas", title: "Un detalle", lead: "Bombillas y accesorios para sumar a otro regalo.", image: "regalo-complementos", focus: "right center" },
] as const;

/** The «desde» price streams in on its own, so the cards and their links never wait for the catalog. */
async function GiftFrom({ kind }: { kind: (typeof giftWays)[number]["key"] }) {
  const from = getHomeGiftFromPrices(await readHomeCatalog())[kind];
  return from !== null ? <span className={sections.giftFrom}>desde <strong>{formatWebPrice(from)}</strong></span> : null;
}

function HomeGiftWays({ season }: { season: "navidad" | "anio-nuevo" | null }) {
  return (
    <ul className={sections.giftGrid}>
      {giftWays.map(({ key, href, title, lead, image, focus }) => (
        <li key={key}>
          <Link href={href} className={sections.giftCard}>
            <span aria-hidden="true" className={sections.giftPhoto}>
              <img src={`/home/${image}-960.webp`} srcSet={`/home/${image}-960.webp 960w, /home/${image}-1600.webp 1600w`} sizes="(width >= 768px) 360px, 100vw" width={960} height={480} alt="" loading="lazy" decoding="async" style={{ objectPosition: focus }} />
              {season === "anio-nuevo" ? <span className={sections.giftYear}>2027</span> : null}
              {season === "navidad" ? <svg viewBox="0 0 58 42" className={sections.giftBow}><path d="M29 22C16 2 2 6 6 18c3 8 14 6 23 4z" fill="#9e1b2c" /><path d="M29 22C42 2 56 6 52 18c-3 8-14 6-23 4z" fill="#8a1626" /><path d="M29 22 20 40h4l5-12 5 12h4z" fill="#7d1626" /><circle cx="29" cy="21" r="5.5" fill="#b8283c" /></svg> : null}
            </span>
            <span className={sections.giftHead}>
              <span className={sections.giftTitle}>{title}</span>
              <Suspense fallback={null}><GiftFrom kind={key} /></Suspense>
            </span>
            <span className={sections.giftLead}>{lead}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** `focus` frames the scene on its products: `y` and `zoom` (from the right edge, where the products stand) while the
 * card is a wide strip, `x` once it is the tall desktop card. */
function CategoryCard({ href, title, description, imageSrc, focus }: {
  href: string; title: string; description: string; imageSrc: string; focus: { x: string; y: string; zoom: number };
}) {
  return (
    <Link href={href} className={categoryStyles.photoCard}>
      <img src={imageSrc} alt="" width={1080} height={608} loading="lazy" decoding="async" className={categoryStyles.photo} style={{ "--photo-x": focus.x, "--photo-y": focus.y, "--photo-zoom": focus.zoom } as CSSProperties} />
      <div className={categoryStyles.copy}>
        <h3>{title}</h3>
        <p>{description}</p>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={categoryStyles.arrow}>
          <path d="M4 12h16m-6-6 6 6-6 6" />
        </svg>
      </div>
    </Link>
  );
}

const readHomeCatalog = cache(async () => {
  await connection();
  return getPublicCatalog();
});

async function FeaturedProducts() {
  const [catalog, order, viewed] = await Promise.all([readHomeCatalog(), getHomeFeaturedOrder(), getMostViewedProductIds()]);
  const products = getHomeFeaturedProducts(catalog, order, viewed);
  // Owner decision 10/12: the most visited perfumes first, then the saved order.
  const featuredProducts = sortFeaturedForDisplay(products, homeFeaturedRanking(viewed, order), (product) => getHomeCardPricing(product)?.special ?? 0);
  if (!featuredProducts.length) return null;

  return (
    <>
      <h2 id="home-featured-title" className={featuredStyles.sectionTitle}>LOS MÁS ELEGIDOS DE SF STORE</h2>
      {/* Owner decision 01/12: perfume note chips on the cards, worked out here so the client card ships no research data. */}
      <HomeProductCarousel products={withPerfumeCardNotes(featuredProducts)} hideLabel />
    </>
  );
}

async function HomeScentFinder() {
  const [catalog, order, viewed] = await Promise.all([readHomeCatalog(), getHomeFeaturedOrder(), getMostViewedProductIds()]);
  // Owner request 10/12: no perfume of «Los más elegidos» or of an earlier tab is repeated.
  const groups = getHomeScentGroups(catalog, order, viewed).map(group => ({ ...group, products: withPerfumeCardNotes(group.products) }));
  return groups.length ? <RitualMatero groups={groups} id="como-queres-oler" title="¿Cómo querés oler?"
    tabsLabel="Perfumes según cómo querés oler" layout="featured" groupLabel={false} deep /> : null;
}

async function HomeReelsSection() {
  const reels = await getHomeReels(await readHomeCatalog());
  return reels.length ? <HomeReels reels={reels} /> : null;
}

async function HomeSetSection() {
  const { mates, bombillas, termos } = getHomeSetOptions(await readHomeCatalog());
  return mates.length ? <HomeSetBuilder mates={mates} bombillas={bombillas} termos={termos} /> : null;
}

async function HomeCollections() {
  const [catalog, order, viewed] = await Promise.all([readHomeCatalog(), getHomeFeaturedOrder(), getMostViewedProductIds()]);
  return getHomeCollections(catalog, order, viewed).map(collection => (
    <section key={collection.id} id={collection.id} aria-labelledby={`home-${collection.id}-title`} className={`${featuredStyles.section} mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-10`}>
      <h2 id={`home-${collection.id}-title`} className={featuredStyles.sectionTitle}>{collection.title}</h2>
      <HomeProductCarousel products={withPerfumeCardNotes(collection.products)} hideLabel />
    </section>
  ));
}

async function HomeRitualMatero() {
  const catalog = await readHomeCatalog();
  // «Los más elegidos» holds perfumes only (owner rule 01/12), so featured mates and termos are never repeated: they
  // show here, first in their tab (availableFirst puts featured publications ahead).
  const products = getHomeEligibleProducts(catalog.filter((product) => product.category === "mates"));
  // Owner decision 20/11: only three tabs; the other matero categories stay in the catalog.
  const groups = [
    { label: "Mates", slugs: ["mates"] },
    { label: "Termos", slugs: ["termos"] },
    { label: "Yerbas", slugs: ["yerbas"] },
  ].map(({ label, slugs }) => ({
    label,
    products: availableFirst(products.filter((product) => slugs.includes(product.categorySlug ?? product.category))).slice(0, 8),
  })).filter((group) => group.products.length);
  return groups.length ? <RitualMatero groups={groups} /> : null;
}

export default async function Home() {
  // The home renders per request, so the Christmas look (owner decisions 14/12) and the New Year one (mockup approved
  // 17/12) are decided here, on today's date.
  await connection();
  const christmas = christmasPhase(new Date());
  const newYear = newYearPhase(new Date());
  const season = christmas ? "navidad" : newYear ? "anio-nuevo" : null;

  const generalWhatsAppLink = buildWhatsAppUrl(
    "Hola SFSTORE, quiero hacer un regalo y necesito ayuda para elegir.",
  );
  // Banners edited from the admin (Datos de la tienda → Banners de portada), with their dates applied now.
  const [heroSlides, visitDays] = await Promise.all([getHomeSlides(), getFreeShowroomDays()]);

  const giftsSection = (
    <section id="regalos" data-leaf="both" data-leaf-small="" className={`${sections.leaves} ${christmas ? sections.giftsXmas : newYear ? sections.giftsNewYear : ""} mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-10`} aria-labelledby="gifts-title">
      <div className={christmas ? sections.giftsFrame : newYear ? sections.giftsFrameNewYear : undefined}>
        <h2 id="gifts-title" className={`${sections.heading} text-2xl font-semibold sm:text-3xl`}>{christmas ? "Regalos para esta Navidad" : newYear ? "Regalos para empezar el 2027" : "Elegí un regalo a tu manera"}</h2>
        <p className={`${sections.text} mt-2 text-sm leading-6`}>
          {christmas === "pedidos" ? "Perfumes, mates y sets listos para regalar. Pedí hasta el jueves 18/12 y llegan antes de Navidad."
            : christmas ? "Perfumes, mates y sets listos para regalar."
            : newYear === "despedida" ? "Perfumes, mates y sets para regalar en la cena de fin de año o para estrenar el año vos."
            : newYear ? "Perfumes, mates y sets para estrenar el año." : "Explorá opciones según sus gustos y tu presupuesto."}
        </p>
        {/* WhatsApp help is the «¿No sabés qué elegir?» block right below, not repeated here. */}
        <HomeGiftWays season={season} />
      </div>
    </section>
  );

  return (
    <main data-storefront-theme="boutique" className={`${surface.pageBackground} ${sections.page} min-h-screen font-sans`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildLocalBusinessJsonLd()) }} />
      <SiteHeader />

      <h1 className="sr-only">Perfumes árabes, mates y regalos</h1>

      <div className="relative mx-auto max-w-6xl">
        <HomeHeroSlider slides={heroSlides} />
        {christmas ? <a href="#regalos" className="xmas-only xmas-tag"><span>Regalos de Navidad<small>Elegí por quién lo recibe</small></span></a> : null}
        {newYear ? <a href="#regalos" className="ny-only ny-tag"><span>Brindá con estilo<small>Regalos para empezar el año</small></span></a> : null}
      </div>

      {/* Owner request 30/12: showroom visits, between the banner and the benefits. */}
      {visitDays.length ? <HomeVisits days={visitDays} /> : null}

      <section data-leaf="right" data-leaf-small="" className={`${sections.leaves} mx-auto max-w-6xl px-5 py-3 sm:px-8 lg:py-4`}>
        <div className="grid gap-2 md:grid-cols-3">
          {benefits.map((benefit) => (
            <BenefitCard key={benefit.title} benefit={benefit} />
          ))}
        </div>
      </section>

      {/* Christmas (owner decisions 14/12) and New Year: the gifts come up, right under the benefits. */}
      {season ? giftsSection : null}

      <div data-storefront-theme="boutique" className={[featuredStyles.discovery, sections.leaves, "font-sans"].join(" ")} data-leaf="right" style={{ "--leaf-right": "62%" } as CSSProperties}>
        <section id="explorar" data-leaf="left" data-leaf-small="" className={`${sections.leaves} mx-auto max-w-6xl px-5 py-5 sm:px-8 lg:py-8`} aria-labelledby="explore-title">
          <h2 id="explore-title" className={featuredStyles.sectionTitle}>¿Qué estás buscando?</h2>
          <div className={categoryStyles.grid}>
            <CategoryCard href="/perfumes" title="Perfumes árabes" description="Encontrá tu próxima fragancia." imageSrc="/home/category-perfumes.webp" focus={{ x: "100%", y: "50%", zoom: 1.2 }} />
            <CategoryCard href="/mates" title="Mates" description="Tradición en cada cebada" imageSrc="/home/category-mates.webp" focus={{ x: "100%", y: "bottom", zoom: 1.3 }} />
            <CategoryCard href="/mates?categoria=termos" title="Termos" description="Compañeros en cada aventura" imageSrc="/home/category-termos.webp" focus={{ x: "92%", y: "20%", zoom: 1 }} />
            <CategoryCard href="/mates" title="Accesorios materos" description="Todo para acompañar tu ritual" imageSrc="/home/category-accesorios.webp" focus={{ x: "100%", y: "80%", zoom: 1.3 }} />
          </div>
        </section>

        <section id="productos" aria-labelledby="home-featured-title" data-leaf="both" style={{ "--leaf-left": "8rem", "--leaf-right": "55%" } as CSSProperties} className={`${featuredStyles.section} ${sections.leaves} mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-10`}>
          <Suspense fallback={<div className={featuredStyles.loading} aria-hidden="true" />}>
            <FeaturedProducts />
          </Suspense>
        </section>

        {/* Owner request 25/12: the store's own Instagram reels, right below «Los más elegidos». */}
        <Suspense fallback={null}>
          <HomeReelsSection />
        </Suspense>

        {/* Owner request 10/12: the scent finder follows. */}
        <Suspense fallback={null}>
          <HomeScentFinder />
        </Suspense>

        <Suspense fallback={null}>
          <HomeCollections />
        </Suspense>

        <Suspense fallback={null}>
          <HomeRitualMatero />
        </Suspense>

        {/* Owner request 10/12: right below Ritual Matero. */}
        <Suspense fallback={null}>
          <HomeSetSection />
        </Suspense>
      </div>

      {season ? null : giftsSection}

      <section data-leaf="left" style={{ "--leaf-left": "30%" } as CSSProperties} className={`${sections.leaves} mx-auto max-w-6xl px-5 pb-16 pt-4 sm:px-8`} aria-labelledby="advice-title">
        <div className={`${sections.advice} flex flex-col items-start gap-5 rounded-[1.25rem] px-6 py-7 sm:flex-row sm:items-center sm:justify-between lg:px-10`}>
          <div><h2 id="advice-title" className="text-xl font-extrabold tracking-[-0.02em]">¿No sabés cuál elegir?</h2><p className={`${sections.adviceText} mt-1 text-[15px]`}>Contanos para quién es y cuánto querés gastar, y te recomendamos por WhatsApp.</p></div>
          <a href={generalWhatsAppLink} target="_blank" rel="noopener noreferrer" className={`${sections.adviceButton} inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-6 py-3 text-sm font-bold`}>Pedir una recomendación<span className="sr-only"> por WhatsApp, abre una pestaña nueva</span></a>
        </div>
      </section>
    </main>
  );
}




