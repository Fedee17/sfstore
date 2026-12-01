import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/perfumes", "/mates", "/producto/"],
      disallow: ["/admin", "/checkout", "/carrito", "/api"],
    },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
