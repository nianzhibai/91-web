import { useSyncExternalStore } from "react";

const DESKTOP_QUERY = "(min-width: 900px) and (hover: hover) and (pointer: fine)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useShortsDesktopLayout() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false
  );
}

function subscribeViewportAspect(onChange: () => void) {
  window.addEventListener("resize", onChange);
  window.addEventListener("orientationchange", onChange);
  return () => {
    window.removeEventListener("resize", onChange);
    window.removeEventListener("orientationchange", onChange);
  };
}

function readViewportAspect() {
  if (window.innerWidth <= 0 || window.innerHeight <= 0) return 0;
  return Math.round((window.innerWidth / window.innerHeight) * 100) / 100;
}

export function useShortsViewportAspect() {
  return useSyncExternalStore(subscribeViewportAspect, readViewportAspect, () => 0);
}
