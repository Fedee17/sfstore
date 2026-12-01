// Owner request 01/12: a photo taken in hand or in front of a scene fills a short card frame (zoom), while a product shot
// on a plain backdrop stays whole. A plain backdrop shows as an even border around the product.
const SAMPLE = 24;
const TOLERANCE = 32;
// Measured on the 46 store perfume photos (01/12): scenes reach 0.52 at most; backdrop shots 0.84 (a box touching the
// edge) to 1.
const PLAIN_SHARE = 0.7;

/** Whether the outer ring of an RGBA square of `size` pixels is one even colour (a studio backdrop). */
export function hasPlainBorder(pixels: ArrayLike<number>, size: number) {
  const border: number[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x > 0 && y > 0 && x < size - 1 && y < size - 1) continue;
      border.push((y * size + x) * 4);
    }
  }
  const mean = [0, 1, 2].map(channel => border.reduce((sum, offset) => sum + pixels[offset + channel], 0) / border.length);
  const even = border.filter(offset => [0, 1, 2].every(channel => Math.abs(pixels[offset + channel] - mean[channel]) <= TOLERANCE));
  return even.length / border.length >= PLAIN_SHARE;
}

/** "scene" for a photo with a background, "plain" for a backdrop shot, null when the pixels cannot be read. */
export function readPhotoBackground(image: HTMLImageElement): "scene" | "plain" | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE;
    canvas.height = SAMPLE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, SAMPLE, SAMPLE);
    return hasPlainBorder(context.getImageData(0, 0, SAMPLE, SAMPLE).data, SAMPLE) ? "plain" : "scene";
  } catch {
    // A cross-origin photo without CORS cannot be read: it keeps the whole-photo fit.
    return null;
  }
}
