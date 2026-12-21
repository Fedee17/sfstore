import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { FeaturedBoard } from "@/components/admin/storefront/featured-board";
import { requireAdminSession } from "@/lib/admin-session";
import { planHomeFeatured, type FeaturedPlan } from "@/lib/admin/home-featured-view";
import { getHomeCardPricing } from "@/lib/catalog/home-card-presentation";
import { HOME_FEATURED_LIMIT } from "@/lib/catalog/home-selection";
import { getCatalogPublicationsOrThrow } from "@/services/products";
import { readHomeFeaturedOrder } from "@/services/home-featured-order";
import { getMostViewedProductIds } from "@/services/product-views";

export default async function HomeFeaturedOrderPage() {
  await requireAdminSession();
  let plan: FeaturedPlan | null = null;
  try {
    const [catalog, order, viewed] = await Promise.all([getCatalogPublicationsOrThrow(), readHomeFeaturedOrder(), getMostViewedProductIds()]);
    plan = planHomeFeatured(catalog, order, viewed, product => getHomeCardPricing(product)?.special ?? 0);
  } catch { plan = null; }

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    {plan ? <FeaturedBoard plan={plan} limit={HOME_FEATURED_LIMIT} /> : <>
      <h1 className={adminUi.title}>Tienda online</h1>
      <p role="alert" className={dangerNote + " mt-6"}>No pudimos leer los destacados. La portada sigue andando. Recargá y probá de nuevo.</p>
    </>}
  </section></main>;
}
