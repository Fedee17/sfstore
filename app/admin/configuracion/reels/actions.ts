"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdminActionSession } from "@/lib/admin-session";
import { brand } from "@/lib/brand";
import { InstagramError, isInstagramToken } from "@/lib/instagram/api";
import { INSTAGRAM_REELS_CACHE_TAG, parseReelChoice } from "@/lib/instagram/home-reels";
import { connectInstagram, disconnectInstagram, saveReelChoice } from "@/services/instagram";

const PAGE = "/admin/configuracion/reels";
const SAVE_ERROR = "No se pudo guardar. Recargá y probá de nuevo.";
export type ReelsActionResult = { error?: string };

/** The change is already saved: a cache failure is only logged, the hourly read shows it anyway. */
function refreshHome() {
  try { revalidateTag(INSTAGRAM_REELS_CACHE_TAG, { expire: 0 }); revalidatePath("/"); revalidatePath(PAGE); }
  catch { console.warn("[cache] reels: el cambio quedó guardado; no se pudo actualizar la caché."); }
}

export async function connectInstagramAccount(form: FormData): Promise<ReelsActionResult> {
  await requireAdminActionSession();
  const token = String(form.get("token") ?? "").trim();
  if (!isInstagramToken(token)) return { error: "Eso no parece un token. Copialo entero desde Meta." };
  try {
    if (await connectInstagram(token, brand.instagram) === "other-account") return { error: `Ese token no incluye a @${brand.instagram}. Generalo para esa cuenta.` };
  } catch (error) {
    if (!(error instanceof InstagramError)) return { error: SAVE_ERROR };
    return { error: error.reason === "TOKEN_REJECTED" ? "Instagram no aceptó el token. Generá uno nuevo y pegalo." : "Instagram no respondió. Probá de nuevo en unos minutos." };
  }
  refreshHome();
  return {};
}

export async function disconnectInstagramAccount(): Promise<ReelsActionResult> {
  await requireAdminActionSession();
  try { await disconnectInstagram(); } catch { return { error: SAVE_ERROR }; }
  refreshHome();
  return {};
}

export async function saveReel(mediaId: string, productIds: string[], hidden: boolean): Promise<ReelsActionResult> {
  await requireAdminActionSession();
  const choice = parseReelChoice(mediaId, productIds, hidden);
  if (!choice) return { error: SAVE_ERROR };
  try { await saveReelChoice(choice); } catch { return { error: SAVE_ERROR }; }
  refreshHome();
  return {};
}
