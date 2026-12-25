import "server-only";

import { revalidateTag, unstable_cache } from "next/cache";
import { requireAdminSession } from "@/lib/admin-session";
import { InstagramError, newTokenExpiry, readInstagramAccount, readInstagramReels, refreshInstagramToken, tokenRefreshDue, type InstagramReel } from "@/lib/instagram/api";
import { INSTAGRAM_REELS_CACHE_TAG, planHomeReels, type HomeReel, type ReelChoice } from "@/lib/instagram/home-reels";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { PublicProduct } from "@/services/products";

type Connection = { account_id: string; username: string; access_token: string; connected_at: string; refreshed_at: string | null; expires_at: string };

async function readConnection(): Promise<Connection | null> {
  const { data, error } = await getSupabaseAdminClient().from("instagram_connection")
    .select("account_id,username,access_token,connected_at,refreshed_at,expires_at").eq("singleton", true).maybeSingle();
  if (error) throw new Error("INSTAGRAM_CONNECTION_READ_FAILED");
  return data as Connection | null;
}

async function readChoices(): Promise<ReelChoice[]> {
  // The newest changes first: far more rows than the reels that are ever read.
  const { data, error } = await getSupabaseAdminClient().from("instagram_reels").select("media_id,product_ids,hidden").order("updated_at", { ascending: false }).limit(1000);
  if (error) throw new Error("INSTAGRAM_REELS_READ_FAILED");
  return (data ?? []) as ReelChoice[];
}

// The addresses Instagram gives for videos and covers expire, so they are never stored: read every hour, and again on
// each schedule run. A failed read throws, so it is never cached.
const readCachedReels = unstable_cache(async (): Promise<{ reels: InstagramReel[]; choices: ReelChoice[] }> => {
  const connection = await readConnection();
  if (!connection) return { reels: [], choices: [] };
  const [reels, choices] = await Promise.all([readInstagramReels(connection.account_id, connection.access_token), readChoices()]);
  return { reels, choices };
}, ["instagram-reels-v1"], { tags: [INSTAGRAM_REELS_CACHE_TAG], revalidate: 3600 });

/** Store side: the reels with their products. If Instagram or the database fail, the home goes without the section. */
export async function getHomeReels(catalog: PublicProduct[]): Promise<HomeReel[]> {
  try {
    const { reels, choices } = await readCachedReels();
    return planHomeReels(reels, choices, catalog);
  } catch {
    console.warn("INSTAGRAM_REELS_UNAVAILABLE");
    return [];
  }
}

export type InstagramAdminView =
  | { status: "disconnected" }
  | { status: "failed"; username: string; reconnect: boolean }
  | { status: "connected"; username: string; reels: InstagramReel[]; choices: ReelChoice[] };

/** Admin: read now, without the cache. The token never leaves this module. Throws if the database cannot be read. */
export async function readInstagramAdminView(): Promise<InstagramAdminView> {
  await requireAdminSession();
  const [connection, choices] = await Promise.all([readConnection(), readChoices()]);
  if (!connection) return { status: "disconnected" };
  try {
    return { status: "connected", username: connection.username, choices, reels: await readInstagramReels(connection.account_id, connection.access_token) };
  } catch (error) {
    return { status: "failed", username: connection.username, reconnect: error instanceof InstagramError && error.reason === "TOKEN_REJECTED" };
  }
}

/** Saves a token only after Instagram says whose it is and lets us read its reels. */
export async function connectInstagram(token: string, expectedUsername: string): Promise<"ok" | "other-account"> {
  const account = await readInstagramAccount(token);
  if (account.username.toLowerCase() !== expectedUsername.toLowerCase()) return "other-account";
  await readInstagramReels(account.id, token);
  const now = new Date();
  const { error } = await getSupabaseAdminClient().from("instagram_connection").upsert({
    singleton: true, account_id: account.id, username: account.username, access_token: token,
    connected_at: now.toISOString(), refreshed_at: null, expires_at: newTokenExpiry(now),
  }, { onConflict: "singleton" });
  if (error) throw new Error("INSTAGRAM_CONNECTION_SAVE_FAILED");
  return "ok";
}

export async function disconnectInstagram() {
  const { error } = await getSupabaseAdminClient().from("instagram_connection").delete().eq("singleton", true);
  if (error) throw new Error("INSTAGRAM_CONNECTION_SAVE_FAILED");
}

export async function saveReelChoice(choice: ReelChoice) {
  const { error } = await getSupabaseAdminClient().from("instagram_reels").upsert({ ...choice, updated_at: new Date().toISOString() }, { onConflict: "media_id" });
  if (error) throw new Error("INSTAGRAM_REELS_SAVE_FAILED");
}

/** Schedule: renews the token when it is due and, only if Instagram answers, has the home read its reels again. */
export async function maintainInstagram(now = new Date()): Promise<"disconnected" | "checked" | "renewed"> {
  const connection = await readConnection();
  if (!connection) return "disconnected";
  let token = connection.access_token, renewed = false;
  if (tokenRefreshDue(connection, now)) {
    const next = await refreshInstagramToken(token, fetch, now);
    // Only over the token that was renewed: a reconnection made meanwhile wins.
    const { data, error } = await getSupabaseAdminClient().from("instagram_connection")
      .update({ access_token: next.token, refreshed_at: now.toISOString(), expires_at: next.expiresAt })
      .eq("singleton", true).eq("access_token", token).select("singleton");
    if (error) throw new Error("INSTAGRAM_CONNECTION_SAVE_FAILED");
    if (data.length) { token = next.token; renewed = true; }
  }
  await readInstagramReels(connection.account_id, token);
  revalidateTag(INSTAGRAM_REELS_CACHE_TAG, { expire: 0 });
  return renewed ? "renewed" : "checked";
}
