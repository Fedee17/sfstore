"use client";

import { MAX_UPLOAD_FILE_BYTES, assertUploadFormData } from "@/lib/uploads/limits";
import { useActionState } from "react";
import {
  confirmProductImport,
  previewGoogleSheetImport,
  previewProductImport,
  type ProductImportPreviewRow,
  type ProductImportPreviewState,
} from "@/app/admin/productos/importar/actions";
import { getAttributeFieldsForCategory } from "@/lib/catalog/attribute-config";
import {
  initialProductImportConfirmationState,
  type ProductImportConfirmationState,
} from "@/lib/product-import/confirmation";

const supportedSheets = [
  "Producto Perfumes",
  "Termos y Mates",
  "Precios Productos",
];

const emptyImportPreviewState: ProductImportPreviewState = {
  ok: false,
  message: null,
  sheetName: "Producto Perfumes",
  rows: [],
  counts: {
    valid: 0,
    warnings: 0,
    errors: 0,
    create: 0,
    update: 0,
    unchanged: 0,
    review: 0,
    duplicate: 0,
    blocked: 0,
  },
  source: "file",
};

const emptyGoogleImportPreviewState: ProductImportPreviewState = {
  ...emptyImportPreviewState,
  source: "google",
};

const currencyFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function formatMoney(value: number | null) {
  return value !== null ? currencyFormatter.format(value) : "-";
}

function formatDiffValue(
  value: ProductImportPreviewRow["diffs"][number]["currentValue"],
  format: ProductImportPreviewRow["diffs"][number]["format"],
) {
  if (format === "money") return formatMoney(value as number | null);
  if (format === "boolean") return value ? "Sí" : "No";
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "-";
  return value === null || value === "" ? "-" : String(value);
}

function getAttributeSummary(row: ProductImportPreviewRow) {
  const updates = Array.isArray(row.catalogAttributeUpdates)
    ? row.catalogAttributeUpdates
    : [];
  const fields = getAttributeFieldsForCategory(row.categorySlug);

  return updates.map((update) => {
    const field = fields.find((item) => item.key === update.key);
    const values = update.values.map((value) => {
      if (field?.input === "boolean") {
        return value === "true" ? "Sí" : "No";
      }

      return field?.options.find((item) => item.value === value)?.label ?? value;
    });

    return `${update.label}: ${values.join(", ")}`;
  });
}

function StatusBadge({ row }: { row: ProductImportPreviewRow }) {
  const labels = {
    update: "UPDATE",
    create: "CREATE",
    unchanged: "SIN CAMBIOS",
    review: "REVIEW / NEW",
    duplicate: "DUPLICATE",
    blocked: "BLOCKED",
    error: "INVALID",
  } as const;
  if (row.rowState === "warning") {
    return (
      <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold bg-sf-warning-soft text-sf-warning">
        Advertencia
      </span>
    );
  }
  if (row.action === "update" || row.action === "create") {
    return (
      <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold bg-sf-success-soft text-sf-success">
        {labels[row.action]}
      </span>
    );
  }
  if (row.action === "unchanged") {
    return (
      <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold bg-sf-canvas text-sf-muted">
        {labels.unchanged}
      </span>
    );
  }
  if (row.action === "review" || row.action === "duplicate") {
    return (
      <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold bg-sf-warning-soft text-sf-warning">
        {labels[row.action]}
      </span>
    );
  }
  if (row.rowState === "blocked") {
    return (
      <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold bg-sf-danger-soft text-sf-danger">
        {labels.blocked}
      </span>
    );
  }

  if (row.rowState === "error") {
    return (
      <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold bg-sf-danger-soft text-sf-danger">
        {labels.error}
      </span>
    );
  }

  return (
    <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold bg-sf-success-soft text-sf-success">
      Válido
    </span>
  );
}

function CountCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-4">
      <p className="break-words text-xs font-semibold text-sf-muted">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-sf-heading">{value}</p>
    </div>
  );
}

function SheetSelect({
  name = "sheetName",
  defaultValue,
  label,
}: {
  name?: string;
  defaultValue: string;
  label: string;
}) {
  return (
    <label className="grid min-w-0 content-start gap-2 text-sm font-semibold">
      {label}
      <select
        name={name}
        defaultValue={defaultValue}
        className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none focus:border-sf-olive"
      >
        {supportedSheets.map((sheet) => (
          <option key={sheet} value={sheet}>
            {sheet}
          </option>
        ))}
      </select>
    </label>
  );
}

function ImportConfirmationForm({
  previewPayload,
  mode,
  confirmLabel,
  importableRows,
  omittedRows,
}: {
  previewPayload: string;
  mode: "file" | "google";
  confirmLabel: string;
  importableRows: number;
  omittedRows: number;
}) {
  const [confirmState, confirmFormAction, isConfirmPending] = useActionState<
    ProductImportConfirmationState,
    FormData
  >(confirmProductImport, initialProductImportConfirmationState);
  const completed = confirmState.status === "success";

  return (
    <form
      action={confirmFormAction}
      className="flex flex-col gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      <input type="hidden" name="previewPayload" value={previewPayload} />
      <input type="hidden" name="confirmationMode" value={mode} />
      <div className="grid min-w-0 gap-2">
        <p className="break-words text-sm text-sf-muted">
          {importableRows === 0
            ? "No hay actualizaciones seguras para confirmar. Revisá duplicados, filas nuevas y errores."
            : omittedRows > 0
              ? "Hay filas omitidas por errores o productos restringidos. Podés importar las filas válidas."
              : mode === "google"
                ? "Las filas con advertencias se pueden sincronizar. Revisalas antes de confirmar."
                : "Las filas con advertencias se pueden importar. Revisalas antes de confirmar."}
        </p>
        {confirmState.message ? (
          <p
            role={confirmState.status === "error" ? "alert" : "status"}
            aria-live="polite"
            className={
              confirmState.status === "error"
                ? "break-words text-sm font-semibold text-sf-danger"
                : "break-words text-sm font-semibold text-sf-success"
            }
          >
            {confirmState.message}
          </p>
        ) : null}
      </div>
      <button
        type="submit"
        disabled={importableRows === 0 || isConfirmPending || completed}
        className="h-11 shrink-0 whitespace-nowrap rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isConfirmPending
          ? "Sincronizando..."
          : completed
            ? mode === "google"
              ? "Sincronización completada"
              : "Importación completada"
            : confirmLabel}
      </button>
    </form>
  );
}

// Phone layout of the import preview: each row becomes a card and every value carries its column name.
function MobileLabel({ children }: { children: string }) {
  return <span className="mb-1 block text-xs font-semibold text-sf-muted md:hidden">{children}</span>;
}

export function ProductImportTool({
  resultMessage,
  automaticSyncConfigured = false,
}: {
  resultMessage?: string | null;
  automaticSyncConfigured?: boolean;
}) {
  const [filePreviewState, fileFormAction, isFilePending] = useActionState(
    previewProductImport,
    emptyImportPreviewState,
  );
  const [googlePreviewState, googleFormAction, isGooglePending] = useActionState(
    previewGoogleSheetImport,
    emptyGoogleImportPreviewState,
  );
  const previewState =
    googlePreviewState.message || googlePreviewState.rows.length > 0
      ? googlePreviewState
      : filePreviewState;
  const hasRows = previewState.rows.length > 0;
  const isPricePreview = previewState.sheetName === "Precios Productos";
  const omittedRows = previewState.counts.errors + previewState.counts.blocked + previewState.counts.review + previewState.counts.duplicate;
  const importableRows = previewState.rows.filter(
    (row) => row.canImport && !row.excludedFromImport,
  );
  const previewPayload = JSON.stringify(previewState.rows);
  const confirmLabel =
    previewState.source === "google"
      ? "Confirmar sincronización"
      : "Confirmar importación";

  return (
    <div className="grid gap-8">
      {resultMessage ? (
        <div className="rounded-2xl bg-sf-success-soft p-4 text-sm font-semibold text-sf-success">
          {resultMessage}
        </div>
      ) : null}

      <form
        action={fileFormAction}
        onSubmit={event => {
          try { assertUploadFormData(new FormData(event.currentTarget)); }
          catch(error) { event.preventDefault(); event.currentTarget.querySelector<HTMLInputElement>('input[type="file"]')?.setCustomValidity(error instanceof Error ? error.message : "Archivo demasiado grande."); event.currentTarget.reportValidity(); }
        }}
        className="overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5"
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.5fr)] lg:items-start">
          <label className="grid min-w-0 content-start gap-2 text-sm font-semibold">
            Archivo Excel o CSV
            <input
              name="file"
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={event => { const file=event.currentTarget.files?.[0]; event.currentTarget.setCustomValidity(file && file.size>MAX_UPLOAD_FILE_BYTES ? "El archivo supera el límite de 3 MiB." : ""); }}
              required
              className="min-w-0 text-sm font-normal file:mr-3 file:h-10 file:rounded-xl file:border file:border-sf-border file:bg-sf-surface file:px-3 file:font-semibold file:text-sf-olive"
            />
            <span className="text-xs font-normal text-sf-muted">
              Hasta 3 MiB, 2000 filas y 64 columnas. El archivo no se guarda.
            </span>
          </label>

          <SheetSelect
            defaultValue={filePreviewState.sheetName}
            label="Hoja a importar"
          />
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="break-words text-sm text-sf-muted">
            Primero previsualizá el archivo. La importación real se confirma después.
          </p>
          <button
            type="submit"
            disabled={isFilePending}
            className="h-11 shrink-0 whitespace-nowrap rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isFilePending ? "Leyendo archivo..." : "Previsualizar"}
          </button>
        </div>
      </form>

      <div className="flex items-center gap-4">
        <div className="h-px flex-1 bg-sf-border" />
        <p className="text-center text-xs font-semibold text-sf-muted">
          O sincronizar desde Google Sheets
        </p>
        <div className="h-px flex-1 bg-sf-border" />
      </div>

      <div className="rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5">
        <p className="text-sm font-semibold">
          {automaticSyncConfigured
            ? "Sincronización automática configurada"
            : "Sincronización automática pendiente de URL pública"}
        </p>
        <p className="mt-1 text-sm text-sf-muted">
          La vista previa desde Google Sheets queda como respaldo.
        </p>
      </div>

      <form
        action={googleFormAction}
        className="overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5"
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.5fr)] lg:items-start">
          <label className="grid min-w-0 content-start gap-2 text-sm font-semibold">
            Link público del Google Sheet
            <input
              name="sheetUrl"
              type="url"
              required
              placeholder="https://docs.google.com/spreadsheets/d/ID/edit#gid=123456789"
              className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none focus:border-sf-olive"
            />
            <span className="text-xs font-normal text-sf-muted">
              Se leen los valores sin el redondeo del formato.
            </span>
          </label>

          <SheetSelect
            defaultValue={googlePreviewState.sheetName}
            label="Hoja lógica"
          />
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="break-words text-sm text-sf-muted">
            Ejemplo: https://docs.google.com/spreadsheets/d/ID/edit#gid=123456789
          </p>
          <button
            type="submit"
            disabled={isGooglePending}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isGooglePending ? "Trayendo datos..." : "Traer datos"}
          </button>
        </div>
      </form>

      <section className="rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5">
        <p className="text-sm font-semibold">
          Columnas opcionales de atributos
        </p>
        <div className="mt-3 grid gap-2 text-sm text-sf-muted lg:grid-cols-2">
          <div className="rounded-xl bg-sf-canvas p-3">
            <p className="font-semibold text-sf-heading">Perfumes</p>
            <p className="mt-1 break-words">
              Categoría comercial, Familia olfativa, Intensidad, Momento, Género y Disponible como decant.
            </p>
          </div>
          <div className="rounded-xl bg-sf-canvas p-3">
            <p className="font-semibold text-sf-heading">Mates</p>
            <p className="mt-1 break-words">
              Tipo de mate, Material, Color y Uso.
            </p>
          </div>
        </div>
        <p className="mt-3 text-xs text-sf-muted">
          Separá varios valores con coma o punto y coma. Una celda vacía no cambia nada.
        </p>
      </section>

      {previewState.message ? (
        <div
          className={
            previewState.ok
              ? "rounded-2xl bg-sf-success-soft p-4 text-sm font-semibold text-sf-success"
              : "rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger"
          }
        >
          <p className="break-words">{previewState.message}</p>
        </div>
      ) : null}

      {hasRows ? (
        <section className="grid gap-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {isPricePreview ? (
              <>
                <CountCard label="Actualizar" value={previewState.counts.update} />
                <CountCard label="Sin cambios" value={previewState.counts.unchanged} />
                <CountCard label="Revisión / nuevo" value={previewState.counts.review} />
                <CountCard label="Duplicados" value={previewState.counts.duplicate} />
                <CountCard label="Bloqueados" value={previewState.counts.blocked} />
                <CountCard label="Inválidos" value={previewState.counts.errors} />
              </>
            ) : (
              <>
                <CountCard label="Válidos" value={previewState.counts.valid} />
                <CountCard label="Advertencias" value={previewState.counts.warnings} />
                <CountCard label="Errores" value={previewState.counts.errors} />
                <CountCard label="Crear" value={previewState.counts.create} />
                <CountCard label="Actualizar" value={previewState.counts.update} />
                <CountCard label="Omitidos" value={previewState.counts.blocked + previewState.counts.errors} />
              </>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">
            <div className="overflow-x-auto">
              <table className="block w-full border-collapse text-left text-sm md:table md:min-w-[1120px]">
                <thead className="hidden md:table-header-group bg-sf-canvas text-xs text-sf-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Estado</th>
                    <th className="px-4 py-3 font-semibold">Producto</th>
                    <th className="px-4 py-3 font-semibold">Categoría</th>
                    <th className="px-4 py-3 font-semibold">Precio lista</th>
                    <th className="px-4 py-3 font-semibold">Efectivo/transferencia</th>
                    <th className="px-4 py-3 font-semibold">Costo</th>
                    <th className="px-4 py-3 font-semibold">Cambios efectivos</th>
                    <th className="px-4 py-3 font-semibold">Avisos</th>
                  </tr>
                </thead>
                <tbody className="block md:table-row-group divide-y divide-sf-border/80">
                  {previewState.rows.map((row) => (
                    <tr key={row.key} className="block space-y-3 p-4 align-top md:table-row md:space-y-0 md:p-0">
                      <td className="block md:table-cell md:px-4 md:py-4">
                        <StatusBadge row={row} />
                        <p className="mt-2 text-xs text-sf-muted">
                          Fila {row.rowNumber}
                        </p>
                      </td>
                      <td className="block min-w-0 md:table-cell md:px-4 md:py-4">
                        <p className="max-w-xs break-words font-semibold text-sf-heading">
                          {row.name}
                        </p>
                        <p className="mt-1 max-w-xs break-all text-xs text-sf-muted">
                          {row.slug}
                        </p>
                        {!isPricePreview ? (
                          <p className="mt-1 text-xs text-sf-muted">
                            Stock inicial: {row.stock}
                          </p>
                        ) : null}
                      </td>
                      <td className="block md:table-cell md:px-4 md:py-4"><MobileLabel>Categoría</MobileLabel>
                        <p className="break-words font-semibold">{row.categoryName}</p>
                        <p className="mt-1 break-all text-xs text-sf-muted">
                          {row.categorySlug}
                        </p>
                      </td>
                      <td className="block md:table-cell md:px-4 md:py-4 font-semibold"><MobileLabel>Precio lista</MobileLabel>
                        {formatMoney(row.price)}
                      </td>
                      <td className="block md:table-cell md:px-4 md:py-4 font-semibold text-sf-olive"><MobileLabel>Efectivo/transferencia</MobileLabel>
                        {formatMoney(row.transferPrice)}
                      </td>
                      <td className="block md:table-cell md:px-4 md:py-4"><MobileLabel>Costo</MobileLabel>{formatMoney(row.cost)}</td>
                      <td className="block md:table-cell md:px-4 md:py-4"><MobileLabel>Cambios efectivos</MobileLabel>
                        <div className="grid max-w-xs gap-1.5 text-xs text-sf-muted">
                          {row.diffs.length > 0 ? (
                            row.diffs.map((diff) => (
                              <p key={diff.field} className="break-words">
                                <strong>{diff.label}</strong>: {formatDiffValue(diff.currentValue, diff.format)} → {formatDiffValue(diff.nextValue, diff.format)}
                              </p>
                            ))
                          ) : row.action !== "unchanged" && getAttributeSummary(row).length > 0 ? (
                            getAttributeSummary(row).map((summary) => (
                              <p key={summary} className="break-words">
                                {summary}
                              </p>
                            ))
                          ) : (
                            <p className="text-sf-muted">Sin cambios efectivos</p>
                          )}
                        </div>
                      </td>
                      <td className="block md:table-cell md:px-4 md:py-4"><MobileLabel>Avisos</MobileLabel>
                        <div className="grid max-w-sm gap-2">
                          {row.errors.map((error) => (
                            <p
                              key={error}
                              className="break-words rounded-xl bg-sf-danger-soft px-3 py-2 text-xs font-semibold text-sf-danger"
                            >
                              {error}
                            </p>
                          ))}
                          {row.warnings.map((warning) => (
                            <p
                              key={warning}
                              className="break-words rounded-xl bg-sf-canvas px-3 py-2 text-xs text-sf-muted"
                            >
                              {warning}
                            </p>
                          ))}
                          {row.errors.length === 0 && row.warnings.length === 0 ? (
                            <p className="text-xs text-sf-muted">Sin avisos</p>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ImportConfirmationForm
            key={previewPayload}
            previewPayload={previewPayload}
            mode={previewState.source}
            confirmLabel={confirmLabel}
            importableRows={importableRows.length}
            omittedRows={omittedRows}
          />
        </section>
      ) : null}
    </div>
  );
}





