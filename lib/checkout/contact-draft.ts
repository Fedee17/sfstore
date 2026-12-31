import { useMemo, useSyncExternalStore } from "react";

/** Buyer data typed in the checkout: a reload must not erase it. Personal data, so only in this tab's sessionStorage,
 *  like the shipping address, and removed once the order exists. */
export type ContactDraft = { fullName: string; phone: string; email: string };

const key = "sfstore-checkout-contact";
export const emptyContact: ContactDraft = { fullName: "", phone: "", email: "" };

export function parseContactDraft(text: string | null): ContactDraft {
  try {
    const raw: unknown = JSON.parse(text ?? "null");
    if (!raw || typeof raw !== "object") return emptyContact;
    const record = raw as Record<string, unknown>;
    const field = (name: keyof ContactDraft) => typeof record[name] === "string" ? (record[name] as string).slice(0, 200) : "";
    return { fullName: field("fullName"), phone: field("phone"), email: field("email") };
  } catch { return emptyContact; }
}

export function saveContactDraft(value: ContactDraft) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export function clearContactDraft() {
  try { sessionStorage.removeItem(key); } catch {}
}

const noSubscription = () => () => {};
function readContactDraftText() {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

export function useContactDraft() {
  const text = useSyncExternalStore(noSubscription, readContactDraftText, () => null);
  return useMemo(() => parseContactDraft(text), [text]);
}
