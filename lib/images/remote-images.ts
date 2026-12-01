// Catalog photos live in the public bucket of the project's Supabase Storage. Only that path of that host may go
// through the image optimizer (next.config remotePatterns): anything else is served as is, never fetched by the server.
const PUBLIC_STORAGE_PATH = "/storage/v1/object/public/";

/** remotePatterns entry for the Supabase project in NEXT_PUBLIC_SUPABASE_URL (https only), or null. */
export function supabaseStorageImagePattern(supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  if (!supabaseUrl) return null;
  let url: URL;
  try { url = new URL(supabaseUrl); } catch { return null; }
  if (url.protocol !== "https:" || url.port) return null;
  return { protocol: "https", hostname: url.hostname, port: "", pathname: `${PUBLIC_STORAGE_PATH}**`, search: "" } as const;
}

/** True when the optimizer accepts `src` (same rule as the remote pattern): otherwise render it `unoptimized`. */
export function canOptimizeImage(src: string, supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  const pattern = supabaseStorageImagePattern(supabaseUrl);
  if (!pattern) return false;
  let url: URL;
  try { url = new URL(src); } catch { return false; }
  return url.protocol === "https:" && url.hostname === pattern.hostname && !url.port && !url.search && url.pathname.startsWith(PUBLIC_STORAGE_PATH);
}
