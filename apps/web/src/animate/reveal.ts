import { appStore } from "../state/store.ts";

let pending = false;

/**
 * "Animated GIF" (export bar, dock) and Download → `.gif`: mount the Animate section if needed,
 * scroll its title under the header and focus the chosen animation. A counter, so every click
 * reveals again.
 */
export function revealAnimate(): void {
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
