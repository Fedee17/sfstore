"use client";

import { useEffect } from "react";
import { draftSnapshotKey } from "@/lib/purchases/draft-form";

/** Once a draft is saved, what was kept in this browser while loading it is no longer needed. */
export function ForgetDraftSnapshot({ purchaseId }: { purchaseId: string }) {
  useEffect(() => {
    try {
      localStorage.removeItem(draftSnapshotKey());
      localStorage.removeItem(draftSnapshotKey(purchaseId));
    } catch {}
  }, [purchaseId]);
  return null;
}
