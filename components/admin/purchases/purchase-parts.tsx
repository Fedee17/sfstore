import { adminUi } from "@/components/admin/admin-ui";
import type { PurchaseFact } from "@/lib/commercial-reporting/contracts";

const dayFormat = (year: boolean) => new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });

/** «14 dic»; with the year only when it is not this year. */
export function purchaseDay(day: string, thisYear: string) {
  return dayFormat(!day.startsWith(thisYear)).format(new Date(day + "T12:00:00Z")).replace(".", "");
}

/** Only what is out of the ordinary gets a tag: a normal confirmed purchase shows none. */
export function purchaseTags(purchase: Pick<PurchaseFact, "original" | "dateQuality" | "excluded">) {
  return [
    purchase.original.status === "cancelled" ? ["Cancelada", "bg-sf-danger-soft text-sf-danger"] : null,
    purchase.dateQuality === "imputed" ? ["Fecha estimada", "bg-sf-warning-soft text-sf-warning"] : null,
    purchase.dateQuality === "unknown" ? ["Fecha sin verificar", "bg-sf-warning-soft text-sf-warning"] : null,
    purchase.excluded ? ["De prueba, no cuenta en los informes", "bg-sf-olive-soft text-sf-deep"] : null,
  ].filter(tag => tag !== null);
}

export function PurchaseTags({ purchase }: { purchase: Pick<PurchaseFact, "original" | "dateQuality" | "excluded"> }) {
  const tags = purchaseTags(purchase);
  return tags.length ? <span className="mt-1.5 flex flex-wrap gap-1.5">{tags.map(([text, tone]) => <span key={text} className={adminUi.tag + " " + tone}>{text}</span>)}</span> : null;
}
