import { CatalogFrame, catalogStyles } from "@/components/catalog/catalog-frame";
import { WithdrawalForm } from "@/components/withdrawal-form";
import { WITHDRAWAL_DAYS } from "@/lib/legal/consumer";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata({
  path: "/arrepentimiento",
  title: "Botón de arrepentimiento",
  description: `Si compraste a distancia, podés revocar la compra dentro de los ${WITHDRAWAL_DAYS} días corridos desde que recibiste el producto, sin explicar el motivo. Completá el formulario y te contactamos para coordinar la devolución.`,
});

export default function WithdrawalPage() {
  return (
    <CatalogFrame>
      <section className="mx-auto max-w-2xl px-5 py-10 sm:px-8">
        <h1 className={`${catalogStyles.title} text-3xl sm:text-4xl`}>Botón de arrepentimiento</h1>
        <p className={`${catalogStyles.lead} mt-3 leading-7`}>Tenés {WITHDRAWAL_DAYS} días corridos desde que recibiste el producto para devolverlo, sin explicar el motivo y sin costo. No hace falta registrarte.</p>
        <WithdrawalForm />
        <p className={`${catalogStyles.lead} mt-8 text-sm leading-6`}>
          Te contactamos para coordinar la devolución y el reintegro. Devolvé el producto en el mismo estado en que lo recibiste; los gastos de devolución corren por nuestra cuenta.
          Vale para compras a distancia (Ley 24.240, art. 34, y Código Civil y Comercial, art. 1110).
        </p>
      </section>
    </CatalogFrame>
  );
}
