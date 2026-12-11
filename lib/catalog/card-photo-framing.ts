// Owner-reviewed card framing (13/11/2026) for store photos the default centred crop cuts or leaves off-centre.
// Keyed by the stored file, so a replaced photo falls back to the default centred square crop.
// focusY: vertical crop position in %. width: share of the frame the photo keeps (zoom out); the rest shows a blurred copy.
// zoom: enlargement from the centre for perfume photos whose product fills under 80% of the frame (owner report 10/12:
// «quedaron muy alejados»), up to about the 85% most photos have, without cutting the product.
export type CardPhotoFraming = { focusY: number; width?: number; zoom?: number };

const framings: Record<string, CardPhotoFraming> = {
  "14ab2d31a1b440e0316cb6cdfe220583.webp": { focusY: 0, width: 0.8 }, // Termo GOAT Negro
  "1780979018845-img-4921-optimizada.webp": { focusY: 82 }, // Lattafa Yara Rosa
  "1781366636539-img-4923-optimizada.webp": { focusY: 82 }, // Lattafa Yara Tous
  "1781367271058-whatsapp-image-2026-01-26-at-18-33-16-optimizada.webp": { focusY: 50, width: 0.8 }, // Lattafa Bade'e Al Oud Sublime
  "1781480265866-img-0537-optimizada.webp": { focusY: 0, width: 0.8 }, // Porta mate cuero Marrón
  "1781481867482-img-0531-optimizada.webp": { focusY: 0, width: 0.8 }, // Box Argentina
  "1781481899287-img-0524-optimizada.webp": { focusY: 0, width: 0.8 }, // Box Los Simpson
  "016916cad4267ef625f9809117c7fcfc.webp": { focusY: 50, zoom: 1.13 }, // Salvo Elixir 60 ml
  "2124901325b1b7c44b56512ac54cc346.webp": { focusY: 50, zoom: 1.21 }, // Lattafa Mayar Natural Intense
  "406f4d3e9d1afcbf65b92b7b3c55a59a.webp": { focusY: 50, zoom: 1.3 }, // Momento Riffs
  "55e226e7e64af21f9857cc8902b0a684.webp": { focusY: 50, zoom: 1.16 }, // Lattafa Asad Bourbon
  "5f41b3e5777a244bd1ad210c210f4645.webp": { focusY: 50, zoom: 1.09 }, // Lattafa Yara Rosa
  "69b8c4a716a453aacada2d1d118fa5d6.webp": { focusY: 50, zoom: 1.15 }, // Sceptre Malachite Maison Alhambra
  "6bbe8df45f0829497b0b5ebf1caa1ba4.webp": { focusY: 50, zoom: 1.23 }, // Armaf Club de Nuit Iconic
  "80bde5682d963436f203d4e0f631ef3b.webp": { focusY: 50, zoom: 1.09 }, // Lattafa Yara Moi
  "a17a7d86dc597f2a6a0d0d63726d37bc.webp": { focusY: 50, zoom: 1.16 }, // Lattafa Mayar
  "b8f49c399289ace243e0dccef2be8987.webp": { focusY: 50, zoom: 1.13 }, // Hawas Elixir
  "c07d68d0a3fffe68392113bfce835b35.webp": { focusY: 50, zoom: 1.13 }, // Armaf Club de Nuit Maleka
  "cc8fe3b9dc6c38859c4685d82230ae7e.webp": { focusY: 50, zoom: 1.09 }, // Lattafa Yara Candy
  "cd9702f28fd15f99781be15a3c179c4f.webp": { focusY: 50, zoom: 1.21 }, // Qaed Al Fursan Untamed
  "d423b34a981937757f1bb5cc7c152884.webp": { focusY: 50, zoom: 1.21 }, // Lattafa Khamrah
  "eb96dd49e860be1e41c4cce14ae206eb.webp": { focusY: 50, zoom: 1.09 }, // Lattafa Yara Tous
  "fe781ca13fafa94d38b9be074c1c075f.webp": { focusY: 50, zoom: 1.28 }, // Hawas Tropical
};

export function cardPhotoFraming(url: string | null | undefined): CardPhotoFraming | null {
  const file = url?.split("?")[0].split("/").pop();
  return file ? framings[file] ?? null : null;
}
