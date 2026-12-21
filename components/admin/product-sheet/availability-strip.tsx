import type { ProductAvailability } from "@/lib/products/product-availability";
import { adminUi } from "@/components/admin/admin-ui";
import { availabilityWarnings } from "./sheet-text";

/** Under the title, only when something stops the product from selling or showing on the web. */
export function AvailabilityStrip({ availability }: { availability: ProductAvailability }) {
  const lines = availabilityWarnings(availability);
  if (!lines.length) return null;
  return <div role="status" className={`mt-4 grid gap-0.5 ${adminUi.note}`}>{lines.map(line => <p key={line}>{line}</p>)}</div>;
}
