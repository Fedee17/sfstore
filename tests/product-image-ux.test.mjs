import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  detectProductImageOutputMimeType,
  findMatchingStoredProductImage,
  isSupportedProductImageSourceMimeType,
  normalizeProductImageFileType,
} from "../lib/products/product-image-files.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const form = readFileSync(join(root, "components", "admin", "products", "product-form.tsx"), "utf8");
const actions = readFileSync(join(root, "app", "admin", "productos", "actions.ts"), "utf8");
const imageFiles = readFileSync(join(root, "lib", "products", "product-image-files.ts"), "utf8");
const saveService = readFileSync(join(root, "services", "product-save.ts"), "utf8");
const coordinator = readFileSync(join(root, "lib", "products", "atomic-save.ts"), "utf8");

test("the file input supports one or several images", () => {
  assert.match(form, /name="productImages"[\s\S]*?multiple/);
  assert.match(actions, /formData\.getAll\("productImages"\)/);
});

test("new images have immediate previews and can be removed before saving", () => {
  assert.match(form, /URL\.createObjectURL\(file\)/);
  assert.match(form, /Nuevas imágenes/);
  assert.match(form, /imagen\{pendingImages\.length === 1 \? "" : "es"\} seleccionada/);
  assert.match(form, /removePendingImage\(image\.id\)/);
  assert.match(form, />\s*Quitar\s*</);
});

test("HEIC and HEIF are detected by content and converted before preview or upload", () => {
  // Shared with the banner uploader since 28/11/2026.
  const preparation = readFileSync(join(root, "lib", "products", "client-image-preparation.ts"), "utf8");
  assert.match(preparation, /isHeicFile\(file\)/);
  assert.match(preparation, /normalizeHeicFile\(file, "image\/jpeg"\)/);
  assert.match(form, /from "@\/lib\/products\/client-image-preparation"/);
  assert.match(form, /accept=\{PRODUCT_IMAGE_ACCEPT\}/);
  assert.match(imageFiles, /image\/heic/);
  assert.match(imageFiles, /image\/heif/);
  assert.match(imageFiles, /\.heic,\.heif/);
  assert.match(form, /Preparando \$\{files\.length\} imagen/);
});

test("failed conversion keeps broken files out of the submitted batch", () => {
  assert.match(form, /optimizedFiles\.push\(await prepareProductImage\(file\)\)/);
  assert.doesNotMatch(form, /catch \{\s*optimizedFiles\.push\(file\)/);
  assert.match(form, /replaceSelectedFiles\([\s\S]*pendingImages\.map\(\(image\) => image\.file\)/);
});

test("the server accepts only optimized formats with matching file signatures", () => {
  assert.match(actions, /PRODUCT_IMAGE_OUTPUT_MIME_TYPES\.includes/);
  assert.match(actions, /MAX_PRODUCT_IMAGE_UPLOAD_BYTES/);
  assert.match(actions, /validateProductImageContents\(files\)/);
  assert.match(actions, /detectProductImageOutputMimeType\(header\)/);
  assert.match(actions, /detectedType !== file\.type/);
  assert.match(imageFiles, /bytes\[0\] === 0xff[\s\S]+bytes\[1\] === 0xd8/);
  assert.match(imageFiles, /"RIFF"[\s\S]+"WEBP"/);
});

test("binary signature validation recognizes only JPEG, PNG and WebP output", () => {
  assert.equal(
    detectProductImageOutputMimeType(new Uint8Array([0xff, 0xd8, 0xff, 0x00])),
    "image/jpeg",
  );
  assert.equal(
    detectProductImageOutputMimeType(
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ),
    "image/png",
  );
  assert.equal(
    detectProductImageOutputMimeType(
      new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
    ),
    "image/webp",
  );
  assert.equal(detectProductImageOutputMimeType(new Uint8Array([1, 2, 3])), null);
  assert.equal(isSupportedProductImageSourceMimeType("image/heic"), true);
  assert.equal(isSupportedProductImageSourceMimeType("application/pdf"), false);
});

test("JPEG bytes with a HEIC filename and missing or incorrect MIME preserve the photo and normalize its type", async () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1]);
  for (const type of ["", "image/heic", "application/octet-stream"]) {
    const source = new File([bytes], "IMG_8318.HEIC", { type, lastModified: 1234 });
    const file = await normalizeProductImageFileType(source);
    assert.equal(file.type, "image/jpeg");
    assert.equal(file.name, "IMG_8318.jpg");
    assert.equal(file.lastModified, source.lastModified);
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes);
    assert.equal(source.name, "IMG_8318.HEIC");
    assert.equal(source.type, type);
  }
});

test("PNG and WebP are identified by content without assuming every renamed file is JPEG", async () => {
  for (const [bytes, type, name] of [
    [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "image/png", "photo.png"],
    [[0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], "image/webp", "photo.webp"],
  ]) {
    const file = await normalizeProductImageFileType(new File([new Uint8Array(bytes)], "photo.HEIC"));
    assert.equal(file.type, type);
    assert.equal(file.name, name);
  }
});

test("real HEIC, invalid content and correctly typed JPEG retain the original file for existing conversion and validation", async () => {
  for (const file of [
    new File([new Uint8Array([0, 0, 0, 24]), "ftypheic"], "photo.HEIC", {type:"image/heic"}),
    new File(["invalid"], "photo.HEIC"),
    new File([new Uint8Array([0xff, 0xd8, 0xff])], "photo.jpg", {type:"image/jpeg"}),
  ]) assert.equal(await normalizeProductImageFileType(file), file);
});

test("stored and pending images are rendered in separate sections", () => {
  assert.match(form, /Imágenes actuales/);
  assert.match(form, /Nuevas imágenes/);
  assert.match(form, /product \? <ProductImageGalleryAdmin/);
});

test("multiple uploads append without deleting existing image rows", () => {
  assert.match(saveService, /const images: AtomicProductImage\[\] = \(data \?\? \[\]\)\.map/);
  assert.match(saveService, /images\.push\(/);
  assert.doesNotMatch(saveService, /\.delete\(|\.upsert\(imageRows/);
});

test("a partial upload failure has durable recovery without unsafe immediate deletion", () => {
  assert.match(coordinator, /queueReconciliation\(upload\)[\s\S]+gateway\.upload\(upload\)/);
  assert.match(saveService, /enqueue_product_storage_task/);
  assert.doesNotMatch(saveService, /\.remove\(/);
});

test("pending submit prevents double save and communicates image upload", () => {
  assert.match(form, /useActionState\([\s\S]*submitProduct,[\s\S]*INITIAL_ACTION_STATE/);
  assert.match(form, /const \[actionState, formAction, isSubmitting\]/);
  assert.match(form, /disabled=\{isOptimizingImage \|\| isSubmitting/);
  assert.match(form, /isSubmitting[\s\S]*"Subiendo imágenes\.\.\."/);
  assert.match(form, /action=\{formAction\}/);
});

test("successful image submission releases pending and refreshes current images", () => {
  assert.match(form, /actionState\.status !== "success"/);
  assert.match(form, /handledSubmissionRef\.current = actionState\.submissionId/);
  assert.match(form, /setPendingImages\(\[\]\)/);
  assert.match(form, /syncPendingFiles\(\[\]\)/);
  assert.match(form, /router\.refresh\(\)/);
  assert.match(actions, /status: "success"[\s\S]*submissionId: crypto\.randomUUID\(\)/);
});

test("upload and database errors return visible state and release pending", () => {
  const createBlock = actions.slice(
    actions.indexOf("export async function createProduct"),
    actions.indexOf("export async function updateProduct"),
  );
  const updateBlock = actions.slice(
    actions.indexOf("export async function updateProduct"),
    actions.indexOf("export async function updateComponentGallery"),
  );

  assert.match(createBlock, /catch \(error\) \{\s*return productFormErrorState\(error\)/);
  assert.match(updateBlock, /catch \(error\) \{\s*return productFormErrorState\(error\)/);
  assert.match(form, /role=\{actionState\.status === "error" \? "alert" : "status"\}/);
  assert.doesNotMatch(createBlock, /redirect\(/);
  assert.doesNotMatch(updateBlock, /redirect\(/);
});

test("content identity reuses an existing storage object and prevents retry duplicates", () => {
  const stored = [
    {
      name: "old-timestamp-product.webp",
      metadata: {
        eTag: '"b215b4f14e42986a2509c4f8ea775139"',
        size: 53564,
        mimetype: "image/webp",
      },
    },
  ];

  assert.equal(
    findMatchingStoredProductImage(stored, {
      contentHash: "b215b4f14e42986a2509c4f8ea775139",
      mimeType: "image/webp",
      size: 53564,
    })?.name,
    "old-timestamp-product.webp",
  );
  assert.equal(
    findMatchingStoredProductImage(stored, {
      contentHash: "different",
      mimeType: "image/webp",
      size: 53564,
    }),
    undefined,
  );
  assert.match(saveService, /images\.some\(\(image\) => image\.url === url\)/);
  assert.match(saveService, /imageId\(connector \? `\$\{request\.productId\}:\$\{connector\}` : request\.productId, contentHash\)/);
  assert.match(saveService, /upsert: false/);
});

test("saved images support explicit primary, ordering and deletion", () => {
  assert.match(form, /Principal/);
  assert.match(form, /setPrimaryProductImage/);
  assert.match(form, /moveProductImage/);
  assert.match(form, /run\(moveProductImage, selected\.id, "previous"\)/);
  assert.match(form, /run\(moveProductImage, selected\.id, "next"\)/);
  assert.match(form, /data\.set\("direction", direction\)/);
  assert.match(form, /data\.set\("returnTo", returnTo\)/);
  assert.match(form, /deleteProductImage/);
});

test("products without stored or pending images have explicit empty states", () => {
  assert.match(form, /product \? "Sin fotos"/);
  assert.match(form, /pendingImages\.length > 0/);
});

test("the photo uploader is its own row of the product sheet, inside the form", () => {
  const form = readFileSync(new URL("../components/admin/products/product-form.tsx", import.meta.url), "utf8");
  const uploader = form.indexOf('name="productImages"');
  assert.ok(uploader > form.indexOf("const photoRow = ("), "the uploader lives in the Fotos row");
  assert.ok(uploader < form.indexOf("const nameRow ="));
  assert.match(form, /\["photos", photoRow\]/);
  assert.match(form, /<form\n[\s\S]+rows\.map/, "the rows stay inside the product form");
});
