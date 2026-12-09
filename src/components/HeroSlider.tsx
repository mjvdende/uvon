"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { SlideImage } from "@/content/slider";

const INTERVAL_MS = 6000;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void) {
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}

interface HeroSliderProps {
  images: SlideImage[];
  children?: ReactNode;
}

/**
 * Full-width photo slider used as the homepage hero background (FEATURES.md §7.2).
 * Crossfades every 6 s, pauses on hover/focus and in hidden tabs, supports arrows,
 * dots, swipe and arrow keys. With prefers-reduced-motion it does not autoplay.
 */
export default function HeroSlider({ images, children }: HeroSliderProps) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const reducedMotion = useReducedMotion();
  const touchStartX = useRef<number | null>(null);
  const count = images.length;

  const goTo = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);
  const next = useCallback(() => setIndex((i) => (i + 1) % count), [count]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + count) % count), [count]);

  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const paused = hovered || focused || tabHidden || reducedMotion || count < 2;

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(next, INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, next]);

  if (count === 0) return <>{children}</>;

  // Only mount the current slide and its neighbours, so the browser does not
  // download all photos at once.
  const isMounted = (i: number) => {
    const d = Math.abs(i - index);
    return d <= 1 || d === count - 1;
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Foto's van UVON-bijeenkomsten"
      className="relative isolate overflow-hidden bg-uvon-dark text-white min-h-[600px] md:min-h-[520px] md:h-[70vh] md:max-h-[720px] flex"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") next();
        if (e.key === "ArrowLeft") prev();
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
      }}
    >
      {/* Slides */}
      <div className="absolute inset-0 -z-10" aria-live={paused ? "polite" : "off"}>
        {images.map((img, i) => (
          <div
            key={img.src}
            role="group"
            aria-roledescription="slide"
            aria-label={`Foto ${i + 1} van ${count}`}
            aria-hidden={i !== index}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              i === index ? "opacity-100" : "opacity-0"
            }`}
          >
            {isMounted(i) && (
              <Image
                src={img.src}
                alt={img.alt}
                fill
                priority={i === 0}
                sizes="100vw"
                quality={80}
                className="object-cover"
                style={{ objectPosition: img.focal ?? "50% 50%" }}
              />
            )}
          </div>
        ))}
        {/* Readability overlays */}
        <div className="absolute inset-0 bg-uvon-dark/55 md:bg-transparent md:bg-gradient-to-r md:from-uvon-dark/90 md:via-uvon-dark/55 md:to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-uvon-dark/60 to-transparent" />
      </div>

      {/* Hero content */}
      <div className="relative z-10 flex flex-1 items-center pb-16">{children}</div>

      {/* Controls */}
      {count > 1 && (
        <div className="absolute z-20 bottom-5 inset-x-0 flex items-center justify-center md:justify-end gap-3 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
          <button
            type="button"
            onClick={prev}
            aria-label="Vorige foto"
            className="p-2 rounded-full bg-white/15 hover:bg-white/30 backdrop-blur-sm transition-colors"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-1.5">
            {images.map((img, i) => (
              <button
                key={img.src}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Ga naar foto ${i + 1}`}
                aria-current={i === index}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === index ? "w-6 bg-white" : "w-2 bg-white/45 hover:bg-white/75"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={next}
            aria-label="Volgende foto"
            className="p-2 rounded-full bg-white/15 hover:bg-white/30 backdrop-blur-sm transition-colors"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </section>
  );
}
