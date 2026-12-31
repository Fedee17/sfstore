import { getSavingsPercent } from "../pricing";

type CardProduct = {
  price: number;
  transferPrice?: number | null;
};

export function getHomeCardPricing(product: CardProduct) {
  if (!Number.isFinite(product.price) || product.price <= 0) return null;
  // The public catalog supplies the applicable price. Never impose a discount here.
  const special = typeof product.transferPrice === "number" && Number.isFinite(product.transferPrice) && product.transferPrice > 0
    ? product.transferPrice : product.price;
  return { list: product.price, special, savings: getSavingsPercent(product.price, special), reduced: special < product.price };
}
