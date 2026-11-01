import { type RefObject, useEffect } from "react";
import { heroProgress } from "./progress.ts";

/** Header height without a notch: used only if the sticky offset cannot be read. */
const INSET_PX = 64;

export const nativeTimeline = (): boolean =>
  typeof CSS !== "undefined" && CSS.supports("animation-timeline: view()");

/**
 * Fallback for engines without scroll timelines: while the track intersects, one rAF loop writes
 * `--p` on `target` when it changes. No scroll listener, no React state per frame.
 */
export function useHeroProgress(
  track: RefObject<HTMLElement | null>,
  target: RefObject<HTMLElement | null>,
  reduced: boolean,
): void {
  useEffect(() => {
    const t = track.current;
    const el = target.current;
    if (reduced || t === null || el === null || nativeTimeline()) return;
    // The CSS offset is calc(4rem + safe-area-inset-top): read it, never assume it.
    const inset =
      Number.parseFloat(getComputedStyle(el.closest(".hero-sticky") ?? el).top) || INSET_PX;
    let raf = 0;
    let last = Number.NaN;
    const tick = (): void => {
      const r = t.getBoundingClientRect();
      const p = heroProgress(r.top, r.height, window.innerHeight, inset);
      if (p !== last) el.style.setProperty("--p", String(p));
      last = p;
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      cancelAnimationFrame(raf);
      if (entries.at(-1)?.isIntersecting === true) raf = requestAnimationFrame(tick);
    });
    io.observe(t);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [track, target, reduced]);
}
