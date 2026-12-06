import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { getAdminUser } from "@/lib/admin-session";

type AdminLoginPageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export default async function AdminLoginPage({
  searchParams,
}: AdminLoginPageProps) {
  const user = await getAdminUser();

  if (user) {
    redirect("/admin");
  }

  const params = await searchParams;

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <section className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-12 sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-sf-heading">
          <span className="grid size-8 place-items-center rounded-xl bg-sf-olive text-xs font-bold text-sf-surface">SF</span>
          SFSTORE
        </Link>

        <div className="mt-6 rounded-2xl border border-sf-border/80 bg-sf-surface p-6 sm:p-8">
          <h1 className="text-3xl font-semibold tracking-tight">Ingresar al panel</h1>
          <p className="mt-1 text-sm text-sf-muted">Acceso privado del administrador.</p>

          {params.error ? (
            <div role="alert" className="mt-6 rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">
              {params.error}
            </div>
          ) : null}

          <AdminLoginForm siteKey={(process.env.NEXT_PUBLIC_ADMIN_TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_CHECKOUT_TURNSTILE_SITE_KEY || "").trim()} />
        </div>
      </section>
    </main>
  );
}
