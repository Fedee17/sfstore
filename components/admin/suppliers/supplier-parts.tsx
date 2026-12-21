import { adminUi } from "@/components/admin/admin-ui";

const thisYear = new Date().getUTCFullYear();

/** «16 de diciembre», with the year only when it is not this one. */
export function dayText(date: string) {
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", timeZone: "UTC", ...(date.startsWith(String(thisYear)) ? {} : { year: "numeric" }) }).format(new Date(`${date}T00:00:00Z`));
}

export const count = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`;

/** Status only when it is out of the ordinary: a draft waits for the owner, inactive and cancelled are set aside. */
export function SupplierTag({ tone, children }: { tone: "warning" | "off"; children: string }) {
  return <span className={adminUi.tag + " ml-2 align-[.1em] " + (tone === "warning" ? "bg-sf-warning-soft text-sf-warning" : "text-sf-muted ring-1 ring-sf-border")}>{children}</span>;
}
