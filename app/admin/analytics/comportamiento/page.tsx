import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { BehaviorFallback, BehaviorFriction, BehaviorHours, BehaviorInquiries, BehaviorProducts, BehaviorSources, BehaviorWeek } from "@/components/admin/customer-behavior";
import { PurchaseFunnel, PurchaseFunnelFallback } from "@/components/admin/purchase-funnel";
import { SearchDemand, SearchDemandFallback } from "@/components/admin/search-demand";
import { requireAdminSession } from "@/lib/admin-session";

// Informes › Comportamiento (owner request 11/12/2026): what shoppers do in the store, to adjust the page, campaigns
// and Instagram content. Anonymous daily totals only; every block reads on its own and fails on its own.
export default async function CustomerBehaviorPage() {
  await requireAdminSession();
  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <header><h1 className="text-3xl font-semibold tracking-tight">Comportamiento de clientes</h1>
        <p className="mt-1 text-sm text-sf-muted">Sin datos de quien visita; no incluye bots ni tus propias visitas.</p></header>
      <Suspense fallback={<BehaviorFallback title="Cómo va la semana" />}><BehaviorWeek /></Suspense>
      <Suspense fallback={<BehaviorFallback title="Qué trae clientes" />}><BehaviorSources /></Suspense>
      <Suspense fallback={<BehaviorFallback title="Qué miran y qué compran" />}><BehaviorProducts /></Suspense>
      <Suspense fallback={<BehaviorFallback title="Cuándo entran" />}><BehaviorHours /></Suspense>
      <section className="mt-12 space-y-5" aria-labelledby="friction-title">
        <h2 id="friction-title" className="text-2xl font-semibold tracking-tight">Dónde se traban</h2>
        <Suspense fallback={<BehaviorFallback title="Celular y computadora" />}><BehaviorFriction /></Suspense>
        <div className="grid gap-5 md:grid-cols-3">
          <Suspense fallback={<BehaviorFallback title="Consultas sin stock" />}><BehaviorInquiries /></Suspense>
          <Suspense fallback={<SearchDemandFallback />}><SearchDemand /></Suspense>
        </div>
        <Suspense fallback={<PurchaseFunnelFallback />}><PurchaseFunnel /></Suspense>
      </section>
    </section>
  </main>;
}
