import { appStore } from "../state/store.ts";

/** The Animate section's chunk: DeferredAnimate's `lazy()` and the prefetches share it. */
export const loadAnimate = (): Promise<typeof import("./AnimateSection.tsx")> =>
  import("./AnimateSection.tsx");

/** Hover / focus on an entry point starts the download. */
export const preloadAnimate = (): void => void loadAnimate().catch(() => undefined);

let pending = false;

/**
 * "Animated GIF" (export bar, dock) and Download → `.gif`: mount the Animate section if needed,
 * scroll its title under the header and focus the chosen animation. A counter, so every click
 * reveals again.
 */
export function revealAnimate(): void {
  preloadAnimate();
  pending = true;
  const { animateRequest, setRuntime } = appStore.getState();
  setRuntime({ animateRequest: animateRequest + 1 });
}

/** True once per reveal: the section answers it; a remount with a stale counter does not. */
export function takeReveal(): boolean {
  const answer = pending;
  pending = false;
  return answer;
}
