import { brand, brandLinks } from "@/lib/brand";
import { brandLogoPath } from "@/lib/seo/share-image";
import { getSiteUrl } from "@/lib/seo/site-url";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function buildLocalBusinessJsonLd(siteUrl = getSiteUrl()) {
  const url = new URL("/", siteUrl).href;
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    "@id": `${url}#store`,
    name: brand.name,
    url,
    logo: new URL(brandLogoPath, url).href,
    image: new URL(brandLogoPath, url).href,
    telephone: `+549${brand.whatsapp}`,
    address: { "@type": "PostalAddress", ...brand.location },
    hasMap: brandLinks.maps,
    priceRange: brand.priceRange,
    // Only the hours anyone can walk in: on weekdays the showroom opens by appointment.
    openingHoursSpecification: brand.visitHours.filter(({ walkIn }) => walkIn).map(({ days, opens, closes }) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: days.map(day => WEEKDAYS[day]),
      opens,
      closes,
    })),
    sameAs: [brandLinks.instagram],
  };
}

export function serializeJsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
