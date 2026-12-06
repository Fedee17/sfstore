import Link from "next/link";
import { Suspense } from "react";
import { ProductHistory, ProductHistoryFallback } from "@/components/admin/products/product-history";
import { notFound, redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { ProductForm } from "@/components/admin/products/product-form";
import { ProductAvailabilitySummary } from "@/components/admin/products/product-availability-summary";
import { adminProductAvailability } from "@/lib/products/product-availability";
import { stockAdjustmentHref } from "@/lib/admin/catalog-review";
import { requireAdminSession } from "@/lib/admin-session";
import { getAdminCategories, getAdminProductById } from "@/services/admin";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {parseComponentPublicationSlug,componentPublicationName} from "@/lib/products/component-combos";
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
  if (product && connector) product = { ...product,name:componentPublicationName(connector), product_images: product.product_images?.filter(image => image.combo_connector === connector) };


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
      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-sf-brown">
          Productos
        </p>
        <h1 className="mt-3 text-4xl font-semibold">Editar producto</h1>
        {categoriesResult.error || productResult.error ? (
          <div className="mt-8 rounded-3xl border border-sf-brown/20 bg-sf-surface/70 p-5 text-sm font-semibold text-sf-brown">
            {categoriesResult.error ?? productResult.error}
          </div>
        ) : null}
        {connector ? <p className="mt-4 text-xl font-semibold">{product?.name}</p> : null}
        {product && !connector ? <ProductAvailabilitySummary availability={adminProductAvailability(product)} className="mt-5 rounded-xl border border-sf-brown/20 bg-sf-surface/70 p-4 text-sm">
          {showStockShortcut && product ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-sf-brown/15 pt-3 text-sm">
              <p><span className="font-semibold">Stock:</span> {product.stock} {product.stock === 1 ? "unidad" : "unidades"}</p>
              <Link
                href={stockAdjustmentHref(product)}
                className="inline-flex min-h-11 items-center rounded-full bg-sf-olive px-5 text-sm font-semibold text-sf-on-deep transition hover:bg-sf-olive-strong"
              >
                Ajustar stock
              </Link>
              <Link
                href={`/admin/inventario?view=movements&product=${encodeURIComponent(product.id)}`}
                className="inline-flex min-h-11 items-center rounded-full border border-sf-olive/30 px-5 text-sm font-semibold text-sf-olive-strong transition hover:bg-sf-olive/10"
              >
                Ver movimientos
              </Link>
            </div>
          ) : null}
        </ProductAvailabilitySummary> : null}
        {product?.family_id ? <p className="mt-5 rounded-xl border border-sf-brown/20 p-4">El precio y la combinación se administran en <Link className="underline" href={`/admin/productos/familias/${product.family_id}`}>la familia del SKU</Link>. El precio y SKU no se editan aquí; podés administrar sus fotografías y otros datos.</p> : null}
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
