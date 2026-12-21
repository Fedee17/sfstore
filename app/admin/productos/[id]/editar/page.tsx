import Link from "next/link";
import { Suspense } from "react";
import { ProductHistory, ProductHistoryFallback } from "@/components/admin/products/product-history";
import { notFound, redirect } from "next/navigation";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { AvailabilityStrip } from "@/components/admin/product-sheet/availability-strip";
import { ProductForm } from "@/components/admin/products/product-form";
import { adminProductAvailability } from "@/lib/products/product-availability";
import { stockAdjustmentHref } from "@/lib/admin/catalog-review";
import { requireAdminSession } from "@/lib/admin-session";
import { getAdminCategories, getAdminProductById } from "@/services/admin";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {parseComponentPublicationSlug} from "@/lib/products/component-combos";
import { updateProduct, updateComponentGallery } from "../../actions";

type EditProductPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default async function EditProductPage({
  params,
}: EditProductPageProps) {
  await requireAdminSession();
  const { id: editorId } = await params;
  const publication=parseComponentPublicationSlug(editorId);
  const id=publication?.presentationId??editorId;
  const [categoriesResult, productResult] = await Promise.all([
    getAdminCategories(),
    getAdminProductById(id),
  ]);
  let product = productResult.data;
  const { data: recipe, error: recipeError } = await getSupabaseAdminClient().from("component_recipes").select("id").eq("presentation_product", id).maybeSingle();
  if (recipeError) throw new Error("No se pudo verificar la presentación del producto.");
  if(publication&&!recipe)notFound();
  if(recipe&&!publication)redirect("/admin/productos");
  const connector=publication?.connector;
  let publicationName:string|null=null;
  if (recipe && connector) {
    const { data: offer, error: offerError } = await getSupabaseAdminClient().from("component_offer_publications").select("name").eq("recipe_id", recipe.id).eq("connector", connector).maybeSingle();
    if (offerError) throw new Error("No se pudo consultar el conjunto.");
    publicationName = offer?.name ?? null;
  }
  if (product && connector) product = { ...product,name:publicationName ?? product.name, product_images: product.product_images?.filter(image => image.combo_connector === connector) };


  if (!product && !productResult.error) {
    notFound();
  }

  const categories = categoriesResult.data ?? [];
  const availability = product ? adminProductAvailability(product) : null;
  // Approved mockup 27/11: stock and its audited adjustment in the sheet, except historical identities,
  // component galleries and family variants (their stock is managed elsewhere).
  const showStockShortcut = Boolean(product && !connector && !product.family_id && !adminProductAvailability(product).historical);
  const loadError = categoriesResult.error ?? productResult.error;

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className={adminUi.screen}>
        <Link href="/admin/productos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a productos</Link>
        <h1 className={`mt-2 ${adminUi.title}`}>{product?.name ?? "Producto"}</h1>
        {product?.family_id && !connector ? <p className="mt-1 text-sf-muted">De la <Link className="font-semibold text-sf-olive underline underline-offset-4" href={`/admin/productos/familias/${product.family_id}`}>familia</Link></p> : null}
        {loadError ? (
          <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sf-danger-soft px-4 py-3 text-sf-danger">
            <p>{loadError}</p>
            <Link href={`/admin/productos/${editorId}/editar`} className={adminUi.secondary}>Reintentar</Link>
          </div>
        ) : null}
        {availability && !connector ? <AvailabilityStrip availability={availability} /> : null}
        {product ? (
          <ProductForm
            key={`${id}:${connector ?? "simple"}`}
            action={connector ? updateComponentGallery : updateProduct}
            connector={connector}
            categories={categories}
            product={product}
            readOnly={Boolean(availability?.historical) && !connector}
            submitLabel="Guardar cambios"
            stockActions={showStockShortcut && product ? (
              <Link href={stockAdjustmentHref(product)} className={adminUi.primary}>
                Ajustar stock
              </Link>
            ) : null}
          />
        ) : null}
        {product && !connector ? (
          <Suspense fallback={<ProductHistoryFallback />}>
            <ProductHistory productId={product.id} />
          </Suspense>
        ) : null}
      </section>
    </main>
  );
}
