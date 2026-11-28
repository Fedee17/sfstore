"use client";

// Browser-side preparation of an uploaded photo: HEIC/HEIF converted, then compressed to WebP (JPEG fallback) with its
// longest side up to `maxSide` (1200 px for product photos, more for wide banners). Shared by every admin uploader.
import imageCompression from "browser-image-compression";
import { isHeicFile, normalizeHeicFile } from "heic-normalize";
import {
  MAX_PRODUCT_IMAGE_SOURCE_BYTES,
  isSupportedProductImageSourceMimeType,
  normalizeProductImageFileType,
} from "@/lib/products/product-image-files";

function getOptimizedFileName(fileName: string, extension: "webp" | "jpg") {
  const nameWithoutExtension = fileName.replace(/\.[^/.]+$/, "");
  const safeName = nameWithoutExtension
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${safeName || "producto"}-optimizada.${extension}`;
}

async function optimizeImage(file: File, maxSide: number) {
  try {
    const compressedWebp = await imageCompression(file, {
      maxSizeMB: 0.8,
      maxWidthOrHeight: maxSide,
      useWebWorker: true,
      initialQuality: 0.86,
      fileType: "image/webp",
    });

    return new File(
      [compressedWebp],
      getOptimizedFileName(file.name, "webp"),
      {
        type: "image/webp",
        lastModified: Date.now(),
      },
    );
  } catch {
    const compressedJpeg = await imageCompression(file, {
      maxSizeMB: 0.8,
      maxWidthOrHeight: maxSide,
      useWebWorker: true,
      initialQuality: 0.86,
      fileType: "image/jpeg",
    });

    return new File(
      [compressedJpeg],
      getOptimizedFileName(file.name, "jpg"),
      {
        type: "image/jpeg",
        lastModified: Date.now(),
      },
    );
  }
}

export async function prepareProductImage(source: File, { maxSide = 1200 }: { maxSide?: number } = {}) {
  if (source.size > MAX_PRODUCT_IMAGE_SOURCE_BYTES) {
    throw new Error(`${source.name} supera el limite de 25 MB.`);
  }

  const file = await normalizeProductImageFileType(source);
  const isHeic = await isHeicFile(file);

  if (!isHeic && !isSupportedProductImageSourceMimeType(file.type)) {
    throw new Error(`${file.name} no es una imagen JPG, PNG, WebP, HEIC o HEIF valida.`);
  }

  const normalized = isHeic
    ? await normalizeHeicFile(file, "image/jpeg")
    : file;

  return optimizeImage(normalized, maxSide);
}
