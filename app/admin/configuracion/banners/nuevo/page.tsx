import Link from "next/link";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { BannerForm } from "@/components/admin/banners/banner-form";
import { requireAdminSession } from "@/lib/admin-session";

export default async function NewHomeBannerPage() {
  await requireAdminSession();
  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
      <Link href="/admin/configuracion/banners" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a banners</Link>
      <h1 className="mb-6 mt-2 text-3xl font-semibold tracking-tight">Nuevo banner</h1>
      <BannerForm />
    </section>
  </main>;
}
