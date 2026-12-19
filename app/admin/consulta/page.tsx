import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { CustomerReply } from "@/components/admin/consulta/customer-reply";
import { RetryButton } from "@/components/admin/retry-button";
import { requireAdminSession } from "@/lib/admin-session";
import { getQuickCatalogProducts } from "@/services/admin-catalog";

type CustomerReplyPageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

export default async function CustomerReplyPage({ searchParams }: CustomerReplyPageProps) {
  await requireAdminSession();

  const params = Object.entries(searchParams ? await searchParams : {}).flatMap(([key, value]) => {
    const text = (Array.isArray(value) ? value[0] : value)?.trim();
    return text ? [[key, text] as const] : [];
  });
  const filters = Object.fromEntries(params
    .filter(([key]) => ["category", "status", "stock"].includes(key) || key.startsWith("attribute_"))
    .map(([key, value]) => [key.replace(/^attribute_/, ""), value]));
  const query = params.find(([key]) => key === "search")?.[1] ?? "";
  const recommend = params.some(([key, value]) => key === "mode" && value === "recommend");
  const catalog = await getQuickCatalogProducts();

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <h1 className={adminUi.title + " mb-5"}>Responder a un cliente</h1>
      {catalog.error
        ? <div role="alert" className="flex flex-wrap items-center justify-between gap-x-4 rounded-2xl bg-sf-danger-soft px-4 py-2 font-medium text-sf-danger"><span>No se pudieron leer los productos. Esperá a que carguen antes de pasar precios o stock.</span><RetryButton /></div>
        : <CustomerReply products={catalog.data} initialWay={recommend ? "recommend" : "search"} initialFind={{ query, filters, showAll: false }} />}
    </section>
  </main>;
}
