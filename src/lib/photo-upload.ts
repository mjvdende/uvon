/** Rules for profile photo uploads (FEATURES.md rule 4.3.7). Pure helpers, shared with tests. */

/** Max upload size. Vercel functions accept request bodies up to 4.5 MB. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

export const ALLOWED_PHOTO_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type AllowedPhotoType = keyof typeof ALLOWED_PHOTO_TYPES;

/**
 * Detects the image type from the first bytes of the file, so a renamed non-image
 * (or an SVG with scripts) cannot be stored as a profile photo.
 */
export function detectImageType(bytes: Uint8Array): AllowedPhotoType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
