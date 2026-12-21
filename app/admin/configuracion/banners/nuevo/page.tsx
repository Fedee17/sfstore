import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { BannerForm } from "@/components/admin/banners/banner-form";
import { requireAdminSession } from "@/lib/admin-session";
import { bannerLinkOptions } from "../link-options";

export default async function NewHomeBannerPage() {
  await requireAdminSession();
  const { destinations, products } = await bannerLinkOptions();
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen + " pb-0"}>
    <BannerForm destinations={destinations} products={products} now={new Date().toISOString()} />
  </section></main>;
}
