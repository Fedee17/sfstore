import { CatalogFrame, catalogStyles } from "@/components/catalog/catalog-frame";
import { ProductGrid } from "@/components/product-grid";
import { getPublicProductsByCategory } from "@/services/cached-public-catalog";
import { getCatalogPopularity } from "@/services/product-popularity";
import { connection } from "next/server";
import { availableFirst } from "@/lib/catalog/availability-order";
import { publicationAvailable } from "@/lib/products/public-families";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata({
  path: "/accesorios",
  title: "Accesorios",
  description: "Cabezales, cables y cargadores completos. Elegí el conector de tu equipo.",
});

export default async function AccessoriesPage() {
  await connection(); // Read current stock/catalog at request time, never freeze a build snapshot.
  // Complete chargers first (mobile review 31/12): they were at the bottom, after the loose pieces.
  const [catalog, popularity] = await Promise.all([getPublicProductsByCategory("accesorios"), getCatalogPopularity()]);
  const products = availableFirst(catalog, popularity);
  const sorted = [...products].sort((a, b) => Number(publicationAvailable(b)) - Number(publicationAvailable(a)) || Number(b.kind === "combo") - Number(a.kind === "combo"));
  return <CatalogFrame>
    <section className="storefront-catalog mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <h1 className={`${catalogStyles.title} catalog-title`}>Accesorios</h1>
      <p className={`${catalogStyles.lead} mt-3 text-sm`}>Cabezales y cables por separado o cargadores completos. Revisá el conector antes de elegir.</p>
      <ProductGrid products={sorted} label="Accesorios" presentation="catalog" />
    </section></CatalogFrame>;
}
