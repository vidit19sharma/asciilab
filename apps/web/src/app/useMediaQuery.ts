import { useSyncExternalStore } from "react";

/** Live `matchMedia(query).matches`; re-renders when the query flips. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
  );
}

/** Inspector beside the stage, and the hero Glyph, from here up. */
export const WIDE_QUERY = "(min-width: 1024px)";

/** Phones: overlays are bottom sheets instead of anchored popovers and centred dialogs. */
export const COMPACT_QUERY = "(max-width: 767px)";
