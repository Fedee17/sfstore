import Link from "next/link";
import { Suspense } from "react";
import { ProductHistory, ProductHistoryFallback } from "@/components/admin/products/product-history";
import { notFound, redirect } from "next/navigation";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { ProductForm } from "@/components/admin/products/product-form";
import { ProductAvailabilitySummary } from "@/components/admin/products/product-availability-summary";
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
  // Approved mockup 27/11: stock and its audited adjustment visible at the top, except historical identities,
  // component galleries and family variants (their stock is managed elsewhere).
  const showStockShortcut = Boolean(product && !connector && !product.family_id && !adminProductAvailability(product).historical);

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <Link href="/admin/productos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a productos</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Editar producto</h1>
        {categoriesResult.error || productResult.error ? (
          <div role="alert" className="mt-6 rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">
            {categoriesResult.error ?? productResult.error}
          </div>
        ) : null}
        {connector ? <p className="mt-4 text-xl font-semibold">{product?.name}</p> : null}
        {product && !connector ? <ProductAvailabilitySummary availability={adminProductAvailability(product)} className="mt-5 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 text-sm">
          {showStockShortcut && product ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-sf-border pt-3 text-sm">
              <p><span className="font-semibold">Stock:</span> {product.stock} {product.stock === 1 ? "unidad" : "unidades"}</p>
              <Link
                href={stockAdjustmentHref(product)}
                className="inline-flex min-h-11 items-center rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong"
              >
                Ajustar stock
              </Link>
              <Link
                href={`/admin/inventario?view=movements&product=${encodeURIComponent(product.id)}`}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40"
              >
                Ver movimientos
              </Link>
            </div>
          ) : null}
        </ProductAvailabilitySummary> : null}
        {product?.family_id ? <p className="mt-5 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 text-sm">El precio y la combinación se administran en <Link className="underline" href={`/admin/productos/familias/${product.family_id}`}>la familia del SKU</Link>. El precio y SKU no se editan aquí; podés administrar sus fotografías y otros datos.</p> : null}
        {product ? (
          <ProductForm
            key={`${id}:${connector ?? "simple"}`}
            action={connector ? updateComponentGallery : updateProduct}
            connector={connector}
            categories={categories}
            product={product}
            submitLabel="Guardar cambios"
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
