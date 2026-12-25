import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerNote } from "@/components/admin/orders/list-parts";
import { ReelsBoard } from "@/components/admin/storefront/reels-board";
import { requireAdminSession } from "@/lib/admin-session";
import { catalogItems, type FeaturedItem } from "@/lib/admin/home-featured-view";
import { brand } from "@/lib/brand";
import { readInstagramAdminView, type InstagramAdminView } from "@/services/instagram";
import { getCatalogPublicationsOrThrow } from "@/services/products";

export default async function InstagramReelsPage() {
  await requireAdminSession();
  let data: { view: InstagramAdminView; catalog: FeaturedItem[] } | null = null;
  try {
    const [view, catalog] = await Promise.all([readInstagramAdminView(), getCatalogPublicationsOrThrow()]);
    data = { view, catalog: catalogItems(catalog) };
  } catch { data = null; }

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <h1 className={adminUi.title}>Tienda online</h1>
    {data ? <ReelsBoard view={data.view} catalog={data.catalog} account={brand.instagram} />
      : <p role="alert" className={dangerNote + " mt-6"}>No pudimos leer los reels. La portada sigue andando. Recargá y probá de nuevo.</p>}
  </section></main>;
}
