import Link from "next/link";

import { AdminNav } from "@/components/admin/admin-nav";
import { ConsultationProductCard } from "@/components/admin/consulta/consultation-product-card";
import { PerfumeRecommendationForm } from "@/components/admin/consulta/perfume-recommendation-form";
import { QuickCatalogView } from "@/components/admin/consulta/quick-catalog-view";
import type { QuickCatalogProduct } from "@/lib/admin/quick-catalog";
import {
  getConsultationMode,
  getEligiblePerfumeRecommendationProducts,
  hasEffectivePerfumePreferences,
  parsePerfumeRecommendationPreferences,
  type ConsultationSearchParams,
} from "@/lib/admin/perfume-recommendation-query";
import {
  recommendPerfumeGroups,
  type PerfumeRecommendation,
} from "@/lib/catalog/perfume-recommendation";
import { requireAdminSession } from "@/lib/admin-session";
import { getQuickCatalogProducts } from "@/services/admin-catalog";

type AdminQuickCatalogPageProps = {
  searchParams?: Promise<ConsultationSearchParams>;
};

function ModeNavigation({ mode }: { mode: "search" | "recommend" }) {
  const links = [
    { href: "/admin/consulta", value: "search", label: "Buscar" },
    {
      href: "/admin/consulta?mode=recommend",
      value: "recommend",
      label: "Recomendar",
    },
  ] as const;

  return (
    <nav
      aria-label="Modo de consulta"
      className="mt-5 flex flex-wrap gap-2"
    >
      {links.map((link) => (
        <Link
          key={link.value}
          href={link.href}
          aria-current={mode === link.value ? "page" : undefined}
          className={
            mode === link.value
              ? "inline-flex min-h-11 items-center rounded-xl border border-sf-olive bg-sf-olive px-5 text-sm font-semibold text-sf-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"
              : "inline-flex min-h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-5 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"
          }
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

function RecommendationGroup({
  title,
  description,
  recommendations,
  tone,
}: {
  title: string;
  description: string;
  recommendations: PerfumeRecommendation<QuickCatalogProduct>[];
  tone: "primary" | "secondary" | "unavailable" | "decant";
}) {
  if (recommendations.length === 0) return null;

  return (
    <section className="mt-6">
      <div className="border-b border-sf-border/70 pb-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-0.5 text-sm text-sf-muted">{description}</p>
      </div>
      <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-2">
        {recommendations.map((recommendation) => (
          <ConsultationProductCard
            key={recommendation.product.id}
            product={recommendation.product}
            recommendation={recommendation}
            tone={tone}
          />
        ))}
      </div>
    </section>
  );
}

export default async function AdminQuickCatalogPage({
  searchParams,
}: AdminQuickCatalogPageProps) {
  await requireAdminSession();

  const params = searchParams ? await searchParams : {};
  const mode = getConsultationMode(params);
  const catalog = await getQuickCatalogProducts();
  const preferences = parsePerfumeRecommendationPreferences(params);
  const hasPreferences = hasEffectivePerfumePreferences(preferences);
  const recommendationGroups =
    mode === "recommend" && hasPreferences
      ? recommendPerfumeGroups(
          getEligiblePerfumeRecommendationProducts(catalog.data),
          preferences,
        )
      : null;
  const recommendationCount = recommendationGroups
    ? Object.values(recommendationGroups).reduce(
        (total, recommendations) => total + recommendations.length,
        0,
      )
    : 0;

  return (
    <main className="min-h-screen bg-sf-canvas text-sf-heading">
      <AdminNav />
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">Consulta rápida</h1>
          <p className="mt-1 text-sm text-sf-muted">
            Buscá un producto o recomendá un perfume según lo que busca el cliente.
          </p>
        </div>

        <ModeNavigation mode={mode} />

        {catalog.error ? (
          <p
            role="alert"
            className="mt-5 rounded-2xl bg-sf-danger-soft p-4 text-sm font-semibold text-sf-danger"
          >
            {catalog.error}
          </p>
        ) : null}

        {mode === "search" ? (
          <QuickCatalogView products={catalog.data} params={params} />
        ) : (
          <>
            <PerfumeRecommendationForm preferences={preferences} />

            {!hasPreferences ? (
              <div className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center">
                <h2 className="text-lg font-semibold">
                  Empezá por lo que el cliente ya sabe
                </h2>
                <p className="mt-1 text-sm text-sf-muted">
                  Con un solo criterio alcanza para ver opciones.
                </p>
              </div>
            ) : recommendationCount === 0 ? (
              <div className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center">
                <h2 className="text-lg font-semibold">
                  No encontramos una opción suficientemente cercana
                </h2>
                <p className="mt-1 text-sm text-sf-muted">
                  Probá quitar un criterio o ampliar el presupuesto para ver más alternativas.
                </p>
              </div>
            ) : recommendationGroups ? (
              <>
                <RecommendationGroup
                  title="Recomendados para empezar"
                  description="Las opciones con mejor afinidad y stock para mostrar primero."
                  recommendations={recommendationGroups.primaryRecommendations}
                  tone="primary"
                />
                <RecommendationGroup
                  title="Otras opciones que pueden encajar"
                  description="Alternativas disponibles para ampliar la conversación."
                  recommendations={recommendationGroups.secondaryRecommendations}
                  tone="secondary"
                />
                <RecommendationGroup
                  title="También existe, pero ahora está sin stock"
                  description="Referencias útiles sin disponibilidad inmediata."
                  recommendations={recommendationGroups.unavailableRecommendations}
                  tone="unavailable"
                />
                <RecommendationGroup
                  title="Probalo antes con un decant"
                  description="Opciones de prueba separadas de los frascos completos."
                  recommendations={recommendationGroups.decantRecommendations}
                  tone="decant"
                />
              </>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
