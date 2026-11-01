import { type RefObject, useEffect } from "react";
import { heroProgress } from "./progress.ts";

/** Header height: the sticky offset and the timeline's start inset (§5.3). */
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
    let raf = 0;
    let last = Number.NaN;
    const tick = (): void => {
      const r = t.getBoundingClientRect();
      const p = heroProgress(r.top, r.height, window.innerHeight, INSET_PX);
      if (p !== last) el.style.setProperty("--p", String(p));
      last = p;
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      cancelAnimationFrame(raf);
      if (entries.some((e) => e.isIntersecting)) raf = requestAnimationFrame(tick);
    });
    io.observe(t);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [track, target, reduced]);
}
