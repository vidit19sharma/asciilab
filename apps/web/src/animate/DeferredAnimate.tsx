import { type JSX, lazy, Suspense, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "../app/ErrorBoundary.tsx";
import { useAppStore } from "../state/store.ts";
import { loadAnimate, revealAnimate } from "./reveal.ts";

const AnimateSection = lazy(() => loadAnimate().then((m) => ({ default: m.AnimateSection })));
/** A failed dynamic import is cached by the browser; a reload refetches it (state is in the URL). */
const reload = (): void => window.location.reload();

/**
 * The Animated GIF section's slot: reserves its box (`.animate-slot`, no layout shift) and mounts
 * the chunk once the slot is within 800 px of the viewport or a reveal asks for it. `#animate` is
 * a real anchor before the chunk arrives; arriving with it reveals the section (the browser's own
 * jump ran before this slot existed).
 */
export function DeferredAnimate(): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const requested = useAppStore((s) => s.animateRequest > 0);
  useEffect(() => {
    if (window.location.hash === "#animate") revealAnimate();
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (near || el === null || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "800px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return (
    <div ref={ref} id="animate" className="animate-slot col-span-full">
      {(near || requested) && (
        <ErrorBoundary onRetry={reload}>
          <Suspense fallback={null}>
            <AnimateSection />
          </Suspense>
        </ErrorBoundary>
      )}
    </div>
  );
}
