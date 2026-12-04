import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Phones (< 768px) get full-screen sheets instead of centred dialogs. */
export function useIsPhone(): boolean {
  return useMediaQuery("(max-width: 767px)");
}
