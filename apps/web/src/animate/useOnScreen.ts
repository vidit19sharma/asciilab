import { type RefObject, useEffect, useState, useSyncExternalStore } from "react";

/** True while at least `ratio` of `el` is on screen; false until the first observation. */
export function useOnScreen(el: RefObject<Element | null>, ratio: number): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (node === null || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries.at(-1);
        if (e !== undefined) setOn(e.isIntersecting && e.intersectionRatio >= ratio);
      },
      { threshold: [0, ratio] },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [el, ratio]);
  return on;
}

const onVisibility = (cb: () => void): (() => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};

/** True while the tab is visible. */
export function useTabVisible(): boolean {
  return useSyncExternalStore(onVisibility, () => document.visibilityState === "visible");
}
