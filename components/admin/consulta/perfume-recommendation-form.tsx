import Link from "next/link";

import {
  GetNavigationForm,
  GetNavigationSubmitButton,
} from "@/components/admin/get-navigation-form";
import {
  PERFUME_GENDER_OPTIONS,
  PERFUME_INTENSITY_OPTIONS,
  PERFUME_OCCASION_OPTIONS,
  PERFUME_OLFACTORY_FAMILY_OPTIONS,
} from "@/lib/catalog/attribute-config";
import type { PerfumeRecommendationPreferences } from "@/lib/catalog/perfume-recommendation";

type PerfumeRecommendationFormProps = {
  preferences: PerfumeRecommendationPreferences;
};

function MultiChoice({
  legend,
  name,
  options,
  selected,
}: {
  legend: string;
  name: string;
  options: readonly { label: string; value: string }[];
  selected: string[];
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold">
        {legend}
      </legend>
      <div className="mt-2 flex min-w-0 flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-sf-border bg-sf-canvas px-3 text-sm font-semibold text-sf-muted transition hover:border-sf-olive/40 has-[:checked]:border-sf-olive has-[:checked]:bg-sf-olive-soft has-[:checked]:text-sf-deep focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sf-olive"
          >
            <input
              type="checkbox"
              name={name}
              value={option.value}
              defaultChecked={selected.includes(option.value)}
              className="size-4 accent-sf-olive"
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PerfumeRecommendationForm({
  preferences,
}: PerfumeRecommendationFormProps) {
  return (
    <GetNavigationForm
      className="mt-5 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5"
    >
      <input type="hidden" name="mode" value="recommend" />

      <div className="grid min-w-0 gap-4 md:grid-cols-3">
        <label className="grid min-w-0 gap-2">
          <span className="text-sm font-semibold">
            Género / preferencia
          </span>
          <select
            name="gender"
            defaultValue={preferences.gender ?? ""}
            className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none focus:border-sf-olive"
          >
            <option value="">Sin preferencia</option>
            {PERFUME_GENDER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid min-w-0 gap-2">
          <span className="text-sm font-semibold">
            Intensidad
          </span>
          <select
            name="intensity"
            defaultValue={preferences.intensity ?? ""}
            className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none focus:border-sf-olive"
          >
            <option value="">Sin preferencia</option>
            {PERFUME_INTENSITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid min-w-0 gap-2">
          <span className="text-sm font-semibold">
            Presupuesto máximo
          </span>
          <input
            name="budget"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            defaultValue={preferences.maxTransferPrice ?? ""}
            placeholder="$60.000"
            className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none focus:border-sf-olive"
          />
        </label>
      </div>

      <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-[1.35fr_1fr]">
        <MultiChoice
          legend="Familia o estilo olfativo"
          name="family"
          options={PERFUME_OLFACTORY_FAMILY_OPTIONS}
          selected={preferences.olfactoryFamilies ?? []}
        />
        <MultiChoice
          legend="Ocasión"
          name="occasion"
          options={PERFUME_OCCASION_OPTIONS}
          selected={preferences.occasions ?? []}
        />
      </div>

      <div className="mt-5 flex flex-col gap-3 border-t border-sf-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-sf-muted">
          Completá solo lo que el cliente tenga claro.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/consulta?mode=recommend"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive"
          >
            Limpiar
          </Link>
          <GetNavigationSubmitButton
            pendingLabel="Recomendando..."
            className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive disabled:cursor-not-allowed disabled:opacity-60"
          >
            Ver recomendaciones
          </GetNavigationSubmitButton>
        </div>
      </div>
    </GetNavigationForm>
  );
}
