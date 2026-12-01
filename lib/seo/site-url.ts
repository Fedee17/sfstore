/** Public origin of the store, for absolute URLs (metadataBase, robots, sitemap, JSON-LD). */
export function getSiteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}
