import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { BannerForm } from "@/components/admin/banners/banner-form";
import { requireAdminSession } from "@/lib/admin-session";

export default async function NewHomeBannerPage() {
  await requireAdminSession();
  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
      <Link href="/admin/configuracion/banners" className="text-sm font-semibold text-sf-olive-strong underline-offset-4 hover:underline">← Banners de portada</Link>
      <h1 className="mb-6 mt-3 text-4xl font-semibold">Nuevo banner</h1>
      <BannerForm />
    </section>
  </main>;
}
