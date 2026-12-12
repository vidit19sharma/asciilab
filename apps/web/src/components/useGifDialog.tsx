import { lazy, type ReactNode, Suspense, useRef, useState } from "react";
import { COMPACT_QUERY, useMediaQuery } from "../app/useMediaQuery.ts";

/** The GIF chooser is its own chunk; hovering or focusing a control that opens it starts the load. */
const loadGifDialog = () => import("./GifDialog.tsx");
const GifDialog = lazy(() => loadGifDialog().then((m) => ({ default: m.GifDialog })));
export const preloadGif = (): void => void loadGifDialog().catch(() => undefined);

export interface GifDialogHandle {
  /** Opens the chooser; closing it returns focus to `trigger`. */
  open(trigger: HTMLElement | null): void;
  /** The one dialog instance; mounted from the first open so closing can animate out. */
  element: ReactNode;
}

/** One "Animated GIF" dialog shared by every control that opens it. */
export function useGifDialog(): GifDialogHandle {
  const compact = useMediaQuery(COMPACT_QUERY);
  const [open, setOpen] = useState<boolean | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  return {
    open(trigger) {
      returnFocus.current = trigger;
      setOpen(true);
    },
    element:
      open === null ? null : (
        <Suspense fallback={null}>
          <GifDialog
            open={open}
            compact={compact}
            onOpenChange={setOpen}
            returnFocus={returnFocus}
          />
        </Suspense>
      ),
  };
}
