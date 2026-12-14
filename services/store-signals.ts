import "server-only";

import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { StoreSignal } from "@/lib/catalog/store-signals";

/** Store side, after the response: a failure is logged by code only and never reaches the shopper. */
export async function recordStoreSignal(signal: StoreSignal) {
  try {
    const { error } = await getSupabaseAdminClient().rpc("record_store_signal", { p_kind: signal.kind, p_key: signal.key });
    if (error) console.warn("STORE_SIGNAL_WRITE_FAILED", error.code);
  } catch {
    console.warn("STORE_SIGNAL_WRITE_FAILED");
  }
}
