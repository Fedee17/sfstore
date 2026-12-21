"use server";

import { createHash } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminActionSession } from "@/lib/admin-session";
import { isUuid } from "@/lib/checkout/contract";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { PRODUCT_IMAGES_BUCKET } from "@/lib/products/product-image-deletion";
import {
  BANNER_IMAGE_FOLDER, BANNER_IMAGE_MAX_BYTES, BANNER_IMAGE_TYPES, HOME_BANNERS_CACHE_TAG, bannerStoragePath, parseBannerInput,
  type BannerField,
} from "@/lib/catalog/home-banners";

export type BannerFormState = { status: "idle" } | { status: "error"; message: string; errors?: Partial<Record<BannerField | "desktopImage" | "mobileImage", string>> };

const LIST = "/admin/configuracion/banners";
const SORTING = `${LIST}?orden=1`;
const EXTENSIONS: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

function refresh() {
  // The banner is already saved: a cache failure is only logged, the next five-minute refresh shows it anyway.
  try { revalidateTag(HOME_BANNERS_CACHE_TAG, { expire: 0 }); revalidatePath("/"); revalidatePath(LIST); }
  catch { console.warn("[cache] banners: la operación quedó guardada; no se pudo actualizar la caché."); }
}

function uploadedFile(value: FormDataEntryValue | null) {
  return value instanceof File && value.size > 0 ? value : null;
}

function fileProblem(file: File | null) {
  if (!file) return null;
  if (!(BANNER_IMAGE_TYPES as readonly string[]).includes(file.type)) return "La imagen tiene que ser WebP, JPG o PNG.";
  if (file.size > BANNER_IMAGE_MAX_BYTES) return "La imagen pesa demasiado; volvé a elegirla para que se optimice.";
  return null;
}

async function removeObjects(urls: Array<string | null | undefined>) {
  const paths = urls.map(url => url ? bannerStoragePath(url) : null).filter((path): path is string => Boolean(path));
  if (!paths.length) return;
  const { error } = await getSupabaseAdminClient().storage.from(PRODUCT_IMAGES_BUCKET).remove(paths);
  if (error) console.warn("[banners] No se pudieron borrar imágenes reemplazadas.");
}

/** Creates or edits a banner. Images are uploaded first under banners/<id>/; a failed save removes them again. */
export async function saveHomeBanner(_: BannerFormState, form: FormData): Promise<BannerFormState> {
  await requireAdminActionSession();
  const id = String(form.get("id") ?? "");
  if (id && !isUuid(id)) return { status: "error", message: "No encontramos ese banner." };
  const fields: Record<string, string> = {};
  for (const [key, value] of form.entries()) if (typeof value === "string") fields[key] = value;
  const parsed = parseBannerInput(fields);
  const desktop = uploadedFile(form.get("desktopImage")), mobile = uploadedFile(form.get("mobileImage"));
  const errors: NonNullable<Extract<BannerFormState, { status: "error" }>["errors"]> = parsed.ok ? {} : { ...parsed.errors };
  const desktopProblem = fileProblem(desktop), mobileProblem = fileProblem(mobile);
  if (desktopProblem) errors.desktopImage = desktopProblem;
  if (mobileProblem) errors.mobileImage = mobileProblem;
  if (!id && !desktop) errors.desktopImage = "Elegí la imagen para computadora.";
  if (!parsed.ok || Object.keys(errors).length) return { status: "error", message: "Revisá los campos marcados.", errors };

  const client = getSupabaseAdminClient();
  const bucket = client.storage.from(PRODUCT_IMAGES_BUCKET);
  const existing = id ? await client.from("home_banners").select("image_desktop_url,image_mobile_url").eq("id", id).maybeSingle() : null;
  if (existing && (existing.error || !existing.data)) return { status: "error", message: "No encontramos ese banner. Recargá la página." };
  const bannerId = id || crypto.randomUUID();

  const uploaded: string[] = [];
  async function upload(file: File, kind: "desktop" | "mobile") {
    const bytes = Buffer.from(await file.arrayBuffer());
    const path = `${BANNER_IMAGE_FOLDER}/${bannerId}/${kind}-${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}.${EXTENSIONS[file.type]}`;
    const { error } = await bucket.upload(path, bytes, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (error && !/exists|duplicate/i.test(error.message)) throw new Error("BANNER_UPLOAD_FAILED");
    if (!error) uploaded.push(path);
    return bucket.getPublicUrl(path).data.publicUrl;
  }

  let desktopUrl = existing?.data?.image_desktop_url as string | undefined, mobileUrl = (existing?.data?.image_mobile_url ?? null) as string | null;
  const replaced: Array<string | null> = [];
  try {
    if (desktop) { replaced.push(desktopUrl ?? null); desktopUrl = await upload(desktop, "desktop"); }
    if (mobile) { replaced.push(mobileUrl); mobileUrl = await upload(mobile, "mobile"); }
    else if (fields.removeMobile === "on") { replaced.push(mobileUrl); mobileUrl = null; }
  } catch {
    await removeObjects(uploaded.map(path => bucket.getPublicUrl(path).data.publicUrl));
    return { status: "error", message: "No se pudo subir la imagen. Probá de nuevo." };
  }

  const row = { ...parsed.value, image_desktop_url: desktopUrl!, image_mobile_url: mobileUrl, updated_at: new Date().toISOString() };
  let saveError = null;
  if (id) {
    saveError = (await client.from("home_banners").update(row).eq("id", id)).error;
  } else {
    const last = await client.from("home_banners").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    saveError = last.error ?? (await client.from("home_banners").insert({ ...row, id: bannerId, sort_order: (last.data?.sort_order ?? 0) + 1 })).error;
  }
  if (saveError) {
    await removeObjects(uploaded.map(path => bucket.getPublicUrl(path).data.publicUrl));
    return { status: "error", message: "No se pudo guardar el banner. Probá de nuevo." };
  }
  // Only images this banner no longer uses, and only inside banners/: the original /home images are never touched.
  await removeObjects(replaced.filter(url => url && url !== desktopUrl && url !== mobileUrl));
  refresh();
  redirect(`${LIST}?guardado=${bannerId}`);
}

/** Moves a banner one place up or down and renumbers the whole list 1..n. The list stays in «Cambiar orden». */
export async function moveHomeBanner(form: FormData) {
  await requireAdminActionSession();
  const id = String(form.get("id") ?? ""), direction = form.get("direction");
  if (!isUuid(id) || (direction !== "up" && direction !== "down")) redirect(`${SORTING}&error=1`);
  const client = getSupabaseAdminClient();
  const { data, error } = await client.from("home_banners").select("id,sort_order").order("sort_order").order("id");
  if (error || !data) redirect(`${SORTING}&error=1`);
  const ids = data.map(row => row.id as string), from = ids.indexOf(id), to = from + (direction === "up" ? -1 : 1);
  if (from < 0) redirect(`${SORTING}&error=1`);
  if (to >= 0 && to < ids.length) {
    [ids[from], ids[to]] = [ids[to], ids[from]];
    for (const [index, rowId] of ids.entries()) {
      if (data.find(row => row.id === rowId)?.sort_order === index + 1) continue;
      const { error: writeError } = await client.from("home_banners").update({ sort_order: index + 1 }).eq("id", rowId);
      if (writeError) { refresh(); redirect(`${SORTING}&error=1`); }
    }
    refresh();
  }
  redirect(SORTING);
}

/** Pauses or shows a banner again; its dates still apply when it is on. */
export async function toggleHomeBanner(form: FormData) {
  await requireAdminActionSession();
  const id = String(form.get("id") ?? ""), active = form.get("active") === "true";
  if (!isUuid(id)) redirect(`${LIST}?error=1`);
  const { error } = await getSupabaseAdminClient().from("home_banners").update({ active, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) redirect(`${LIST}?error=1`);
  refresh();
  redirect(`${LIST}?cambiado=${id}`);
}

/** Deletes a banner and its uploaded images. */
export async function deleteHomeBanner(form: FormData) {
  await requireAdminActionSession();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id) || form.get("confirm") !== "on") redirect(`${LIST}?error=1`);
  const { data, error } = await getSupabaseAdminClient().from("home_banners").delete().eq("id", id).select("image_desktop_url,image_mobile_url").maybeSingle();
  if (error || !data) redirect(`${LIST}?error=1`);
  await removeObjects([data.image_desktop_url, data.image_mobile_url]);
  refresh();
  redirect(`${LIST}?borrado=1`);
}
