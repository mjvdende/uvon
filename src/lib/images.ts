/**
 * Image sources from the database (profile photos, event images) can point anywhere.
 * next/image only optimises hosts listed in next.config.ts `remotePatterns` and throws for
 * any other host, which used to crash whole pages (issue #32, FEATURES.md rule 4.3.6).
 * These helpers keep such images working: allowed hosts are optimised, others are shown as-is.
 */

/** Hosts that next.config.ts lets next/image optimise. Keep in sync with `images.remotePatterns`. */
const OPTIMIZED_HOSTS = ["images.unsplash.com"];
const OPTIMIZED_HOST_SUFFIXES = [".public.blob.vercel-storage.com"];

/** Returns a usable image src (site path or http(s) URL), or null for empty/invalid values. */
export function safeImageSrc(value: string | null | undefined): string | null {
  if (!value) return null;
  const src = value.trim();
  if (src.startsWith("/") && !src.startsWith("//")) return src;
  try {
    const url = new URL(src);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** True when next/image may optimise this src; otherwise pass `unoptimized`. */
export function isOptimizableImage(src: string): boolean {
  if (src.startsWith("/") && !src.startsWith("//")) return true;
  try {
    const url = new URL(src);
    if (url.protocol !== "https:") return false;
    return (
      OPTIMIZED_HOSTS.includes(url.hostname) || OPTIMIZED_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix))
    );
  } catch {
    return false;
  }
}

/** True when the URL is a Vercel Blob URL (so it may be deleted from our store). */
export function isBlobUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && OPTIMIZED_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
  } catch {
    return false;
  }
}
