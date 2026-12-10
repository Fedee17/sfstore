import { parseAdminMoneyInput } from "./admin-price-calculation.ts";
import { assertProductStatusTransition, PRODUCT_STATUSES, type ProductStatus } from "./admin-product-policy.ts";
import { listPriceFromCash } from "./commercial-pricing.ts";

/** What the products list shows of a product; `cash` is the cash price charged today. */
export type QuickEditProduct = {
  price: number;
  cash: number | null;
  cost: number | null;
  stock: number;
  status: string;
  web_visible: boolean;
  featured: boolean;
  family_id: string | null;
  cost_usd: number | null;
  historical_identity: boolean;
};

export type QuickEditUpdate = {
  price?: number;
  transfer_price?: number;
  cost?: number;
  cost_source_purchase_item_id?: null;
  status?: ProductStatus;
  web_visible?: boolean;
  featured?: boolean;
};

export type QuickEditPlan = {
  update: QuickEditUpdate;
  approveCash: boolean;
  stock: { newStock: number; reason: string } | null;
};

const USD_MESSAGE = "Este producto se actualiza con el dólar MEP: cambiá su costo en USD o su % en Precios al dólar.";

function amount(value: string, label: string) {
  let cents: bigint;
  try { cents = parseAdminMoneyInput(value); }
  catch { throw new Error(label + ": ingresá un importe válido."); }
  if (cents <= BigInt(0)) throw new Error(label + ": ingresá un importe mayor a cero.");
  return cents;
}

function flag(value: string, label: string) {
  if (value !== "true" && value !== "false") throw new Error(label + ": valor inválido.");
  return value === "true";
}

/**
 * The changes one quick-edit save makes, with the editor's rules: the list price follows the cash price (a family
 * SKU keeps its family's list), USD-priced products keep what the MEP job sets, and stock goes through the audited
 * adjustment with its reason. Only the fields sent and different from today's values are written.
 */
export function planQuickEdit(current: QuickEditProduct, form: FormData): QuickEditPlan {
  if (current.historical_identity) throw new Error("Las identidades historicas no admiten modificaciones operativas.");
  const read = (name: string) => { const value = form.get(name); return typeof value === "string" ? value.trim() : null; };
  const family = Boolean(current.family_id);
  const update: QuickEditUpdate = {};
  let approveCash = false;

  const cashText = read("cash");
  if (cashText !== null) {
    const cents = amount(cashText, "Contado");
    if (cents % BigInt(100) !== BigInt(0)) throw new Error("Contado: los precios van en pesos enteros.");
    const cash = Number(cents / BigInt(100));
    if (cash !== current.cash) {
      if (current.cost_usd !== null) throw new Error(USD_MESSAGE);
      if (family) {
        if (cash > current.price) throw new Error("El contado no puede superar el precio de lista de la familia.");
      } else {
        update.price = listPriceFromCash(cash);
      }
      update.transfer_price = cash;
      approveCash = true;
    }
  }

  const costText = read("cost");
  if (costText !== null) {
    const cost = Number(amount(costText, "Costo")) / 100;
    if (cost !== current.cost) {
      if (current.cost_usd !== null) throw new Error(USD_MESSAGE);
      update.cost = cost;
      update.cost_source_purchase_item_id = null;
    }
  }

  const status = read("status");
  if (status !== null && status !== current.status) {
    if (!PRODUCT_STATUSES.includes(status as ProductStatus)) throw new Error("Estado de producto invalido.");
    update.status = assertProductStatusTransition({
      currentStatus: current.status as ProductStatus,
      nextStatus: status as ProductStatus,
      historicalIdentity: current.historical_identity,
    });
  }

  const web = read("webVisible");
  if (web !== null) {
    const visible = flag(web, "Visible en la web");
    if (visible !== current.web_visible) {
      if (family) throw new Error("La visibilidad de este SKU se administra desde su familia.");
      update.web_visible = visible;
    }
  }

  const featured = read("featured");
  if (featured !== null) {
    const value = flag(featured, "Destacado");
    if (value !== current.featured) update.featured = value;
  }

  let stock: QuickEditPlan["stock"] = null;
  const stockText = read("newStock");
  if (stockText !== null) {
    const newStock = Number(stockText);
    if (!stockText || !Number.isInteger(newStock) || newStock < 0) throw new Error("Stock debe ser un número entero mayor o igual a 0.");
    if (newStock !== current.stock) {
      const reason = read("reason") ?? "";
      if (!reason) throw new Error("Escribí el motivo del cambio de stock.");
      stock = { newStock, reason };
    }
  }

  if (Object.keys(update).length === 0 && !stock) throw new Error("No hay cambios para guardar.");
  return { update, approveCash, stock };
}
