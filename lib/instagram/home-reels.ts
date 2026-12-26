import type { PublicProduct } from "../../services/products";
import { getHomeEligibleProducts, type HomeFeaturedProduct } from "../catalog/home-selection";
import { isUuid } from "../checkout/contract";
import { isMediaId, type InstagramReel } from "./api";

export const INSTAGRAM_REELS_CACHE_TAG = "instagram-reels";
export const HOME_REELS_LIMIT = 8;
export const REEL_PRODUCTS_MAX = 6;

/** What the owner decided about a reel. */
export type ReelChoice = { media_id: string; product_ids: string[]; hidden: boolean };
export type HomeReel = InstagramReel & { video: string } & { products: { product: HomeFeaturedProduct; available: boolean }[] };

export function parseReelChoice(mediaId: unknown, productIds: unknown, hidden: unknown): ReelChoice | null {
  if (!isMediaId(mediaId) || typeof hidden !== "boolean" || !Array.isArray(productIds) || productIds.length > REEL_PRODUCTS_MAX) return null;
  if (!productIds.every(isUuid) || new Set(productIds).size !== productIds.length) return null;
  return { media_id: mediaId, product_ids: productIds, hidden };
}

/** Instagram hands its file over, so it can be played outside it. */
export const isPlayable = <T extends InstagramReel>(reel: T): reel is T & { video: string } => reel.video !== null;

/**
 * The reels of the home, newest first: only those that play there (owner request 25/12/2026). A reel without products is
 * shown too; a product that sold out stays, marked, and
 * one that is no longer published is left out. A product that joined a family is shown as its family.
 */
export function planHomeReels(reels: readonly InstagramReel[], choices: readonly ReelChoice[], catalog: PublicProduct[]): HomeReel[] {
  const chosen = new Map(choices.map(choice => [choice.media_id, choice]));
  const eligible = new Map(getHomeEligibleProducts(catalog).map(product => [product.id, product]));
  const published = new Map<string, PublicProduct>();
  for (const product of catalog) {
    if (product.kind === "combo") continue;
    for (const variant of product.variants ?? []) published.set(variant.id, product);
  }
  for (const product of catalog) if (product.kind !== "combo") published.set(product.id, product);
  return reels.filter(isPlayable).filter(reel => !chosen.get(reel.id)?.hidden).slice(0, HOME_REELS_LIMIT).map(reel => {
    const products = new Map<string, HomeReel["products"][number]>();
    for (const id of chosen.get(reel.id)?.product_ids ?? []) {
      const product = published.get(id);
      if (product) products.set(product.id, { product: eligible.get(product.id) ?? product, available: eligible.has(product.id) });
    }
    return { ...reel, products: [...products.values()] };
  });
}
