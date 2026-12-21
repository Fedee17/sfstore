export type SupplierPurchaseSummaryInput = {
  status: "draft" | "confirmed" | "cancelled";
  total_cost: number | string;
  total_units: number;
  purchase_date: string;
  created_at: string;
};

export type SupplierPurchaseSummary = {
  purchaseCount: number;
  confirmedPurchaseCount: number;
  draftCount: number;
  lastPurchaseDate: string | null;
  totalPurchased: number;
  totalUnits: number;
};

const newestFirst = (left: { purchase_date: string; created_at: string }, right: { purchase_date: string; created_at: string }) =>
  right.purchase_date.localeCompare(left.purchase_date) || right.created_at.localeCompare(left.created_at);

export function summarizeSupplierPurchases(
  purchases: readonly SupplierPurchaseSummaryInput[],
): SupplierPurchaseSummary {
  const confirmed = purchases.filter((purchase) => purchase.status === "confirmed");
  const mostRecent = [...purchases].sort(newestFirst)[0];

  return {
    purchaseCount: purchases.length,
    confirmedPurchaseCount: confirmed.length,
    draftCount: purchases.filter((purchase) => purchase.status === "draft").length,
    lastPurchaseDate: mostRecent?.purchase_date ?? null,
    totalPurchased: confirmed.reduce(
      (total, purchase) => total + Number(purchase.total_cost),
      0,
    ),
    totalUnits: confirmed.reduce(
      (total, purchase) => total + Number(purchase.total_units),
      0,
    ),
  };
}

export type PricedPurchase = {
  status: SupplierPurchaseSummaryInput["status"];
  purchase_date: string;
  created_at: string;
  items: readonly { product_id: string; product_name_snapshot: string; quantity: number; unit_purchase_cost: number | string }[];
};

export type LastPricePaid = { productId: string; name: string; unitCost: number; date: string; units: number; previousCost: number | null };

/**
 * «Último precio que le pagué»: per product, the unit cost (without shipping) of the newest confirmed purchase, the
 * units bought in all of them, and the cost of the purchase before when it was different.
 */
export function lastPricesPaid(purchases: readonly PricedPurchase[]): LastPricePaid[] {
  const products = new Map<string, LastPricePaid & { first: number; compared: boolean }>();
  purchases.filter((row) => row.status === "confirmed").sort(newestFirst).forEach((purchase, index) => {
    for (const item of purchase.items) {
      const cost = Number(item.unit_purchase_cost);
      const known = products.get(item.product_id);
      if (!known) {
        products.set(item.product_id, { productId: item.product_id, name: item.product_name_snapshot, unitCost: cost, date: purchase.purchase_date, units: item.quantity, previousCost: null, first: index, compared: false });
        continue;
      }
      known.units += item.quantity;
      if (known.first !== index && !known.compared) {
        known.compared = true;
        known.previousCost = cost === known.unitCost ? null : cost;
      }
    }
  });
  return [...products.values()].map(row => ({ productId: row.productId, name: row.name, unitCost: row.unitCost, date: row.date, units: row.units, previousCost: row.previousCost }));
}
