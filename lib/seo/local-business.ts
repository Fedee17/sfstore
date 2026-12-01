import { brand, brandLinks } from "@/lib/brand";
import { brandLogoPath } from "@/lib/seo/share-image";
import { getSiteUrl } from "@/lib/seo/site-url";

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
    openingHoursSpecification: [{
      "@type": "OpeningHoursSpecification",
      dayOfWeek: brand.openingHours.days,
      opens: brand.openingHours.opens,
      closes: brand.openingHours.closes,
    }],
    sameAs: [brandLinks.instagram],
  };
}

export function serializeJsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
