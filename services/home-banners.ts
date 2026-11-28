import "server-only";

import { unstable_cache } from "next/cache";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { DEFAULT_HOME_SLIDES, HOME_BANNERS_CACHE_TAG, toHeroSlide, visibleBanners, type HomeBannerRow, type HomeHeroSlide } from "@/lib/catalog/home-banners";

const COLUMNS = "id,title,subtitle,cta_label,cta_href,image_desktop_url,image_mobile_url,image_alt,desktop_position,sort_order,active,starts_at,ends_at";
const MAX_BANNERS = 50;

async function readRows(): Promise<HomeBannerRow[]> {
  const { data, error } = await getSupabaseAdminClient().from("home_banners").select(COLUMNS).order("sort_order").order("id").limit(MAX_BANNERS);
  if (error) throw new Error("HOME_BANNERS_READ_FAILED");
  return (data ?? []) as HomeBannerRow[];
}

// Every banner, cached; the date window is applied on each request, so a scheduled banner appears on time.
const readCachedRows = unstable_cache(readRows, ["home-banners-v1"], { tags: [HOME_BANNERS_CACHE_TAG], revalidate: 300 });

/** Store side: the banners visible now. If they cannot be read, the built-in banners keep the home whole. */
export async function getHomeSlides(now = new Date()): Promise<HomeHeroSlide[]> {
  try {
    return visibleBanners(await readCachedRows(), now).map(toHeroSlide);
  } catch {
    console.warn("HOME_BANNERS_READ_FAILED");
    return DEFAULT_HOME_SLIDES;
  }
}

/** Admin: every banner in order. Throws on a read error (including the migration pending). */
export async function listHomeBanners(): Promise<HomeBannerRow[]> {
  await requireAdminSession();
  return readRows();
}

export async function getHomeBanner(id: string): Promise<HomeBannerRow | null> {
  await requireAdminSession();
  const { data, error } = await getSupabaseAdminClient().from("home_banners").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error("HOME_BANNERS_READ_FAILED");
  return (data ?? null) as HomeBannerRow | null;
}
