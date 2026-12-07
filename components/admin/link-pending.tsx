"use client";

import { useLinkStatus } from "next/link";

/** Marks its parent Link while a slow navigation is pending, so a click is answered at once. Place it inside the Link. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return <span hidden data-link-pending={pending ? "" : undefined} />;
}
