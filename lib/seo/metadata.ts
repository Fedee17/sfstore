import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { shareImage } from "@/lib/seo/share-image";

/**
 * Open Graph fields every page shares. Next.js merges metadata shallowly: a page that defines `openGraph` replaces the
 * layout's whole object, so each page spreads this base instead of losing og:site_name, og:locale and og:type.
 */
export const openGraphBase = { siteName: brand.name, locale: "es_AR", type: "website" } as const;

type ShareImage = { url: string; width?: number; height?: number; alt?: string };

/**
 * Metadata of a public page: its canonical, an Open Graph/Twitter card with its own URL (relative to metadataBase)
 * and, by default, the brand share image. `indexable: false` keeps the page out of the index (follow stays on) and
 * publishes no canonical.
 */
export function pageMetadata({ path, title, description, socialTitle, images = [shareImage], indexable = true }: {
  path: string;
  title: NonNullable<Metadata["title"]>;
  description: string;
  socialTitle?: string;
  images?: readonly ShareImage[];
  indexable?: boolean;
}): Metadata {
  const cardTitle = socialTitle ?? (typeof title === "string" ? title : brand.name);
  return {
    title,
    description,
    ...(indexable ? { alternates: { canonical: path } } : { robots: { index: false, follow: true } }),
    openGraph: { ...openGraphBase, title: cardTitle, description, url: path, images: [...images] },
    twitter: { card: "summary", title: cardTitle, description, images: images.map((image) => image.url) },
  };
}
