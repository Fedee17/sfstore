import { notFound } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { BannerForm } from "@/components/admin/banners/banner-form";
import { requireAdminSession } from "@/lib/admin-session";
import { isUuid } from "@/lib/checkout/contract";
import { getHomeBanner } from "@/services/home-banners";
import { bannerLinkOptions } from "../link-options";

export default async function EditHomeBannerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminSession();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [banner, { destinations, products }] = await Promise.all([getHomeBanner(id), bannerLinkOptions()]);
  if (!banner) notFound();
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen + " pb-0"}>
    <BannerForm banner={banner} destinations={destinations} products={products} now={new Date().toISOString()} />
  </section></main>;
}
