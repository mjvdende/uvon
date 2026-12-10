import Image, { type ImageProps } from "next/image";
import { isOptimizableImage } from "@/lib/images";

/**
 * next/image for URLs stored in the database (profile photos, event images).
 * Hosts that are not in next.config.ts `remotePatterns` are shown unoptimised instead of
 * throwing, so one pasted link can no longer break a page (issue #32).
 * Pass a src that went through `safeImageSrc()`.
 */
export default function DbImage({ src, alt, ...props }: Omit<ImageProps, "src"> & { src: string }) {
  return <Image src={src} alt={alt} unoptimized={!isOptimizableImage(src)} {...props} />;
}
