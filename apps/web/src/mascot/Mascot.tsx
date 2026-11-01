// apps/web/src/mascot/Mascot.tsx
import { type JSX, useEffect, useRef, useState } from "react";
import { useMediaQuery } from "../app/useMediaQuery.ts";
import { FRAMES, type MascotSize, type Mood, type MoodFrames } from "./frames.ts";

export const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** Moods that play once and hold their last frame; every other mood loops. */
const ONCE: ReadonlySet<Mood> = new Set<Mood>(["done"]);
/** The one animated instance on screen (§2 restraint rule); later mounts stay static. */
let owner: symbol | null = null;

export interface MascotProps {
  mood: Mood;
  size: MascotSize;
  className?: string;
}

/** Every size carries `idle`; a mood not generated at a size falls back to it. */
function framesFor(size: MascotSize, mood: Mood): MoodFrames {
  const set = FRAMES[size];
  return set[mood] ?? set.idle!;
}

/** Glyph as precomputed text frames. Decorative: the surrounding copy carries the meaning. */
export function Mascot(props: MascotProps): JSX.Element {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const mood: Mood = reduced ? "idle" : props.mood;
  const clip = framesFor(props.size, mood);
  const loops = !ONCE.has(mood);
  const ref = useRef<HTMLPreElement>(null);
  const [token] = useState(() => Symbol("mascot"));
  const [lead, setLead] = useState(false);
  const [index, setIndex] = useState(0);
  const animate = lead && !reduced && clip.frames.length > 1;

  useEffect(() => {
    if (owner !== null) return;
    owner = token;
    setLead(true);
    return () => {
      owner = null;
    };
  }, [token]);

  useEffect(() => {
    setIndex(0);
    const el = ref.current;
    if (!animate || el === null) return;
    const { fps, frames } = clip;
    const last = frames.length - 1;
    let raf = 0;
    let start: number | null = null;
    let onScreen = true;
    const tick = (t: number): void => {
      start ??= t;
      const i = Math.floor(((t - start) * fps) / 1000);
      setIndex(loops ? i % frames.length : Math.min(i, last));
      if (loops || i < last) raf = requestAnimationFrame(tick);
    };
    // Paused off-screen and in background tabs.
    const sync = (): void => {
      cancelAnimationFrame(raf);
      if (onScreen && document.visibilityState === "visible") raf = requestAnimationFrame(tick);
    };
    const io =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver((entries) => {
            onScreen = entries.at(-1)?.isIntersecting ?? true;
            sync();
          })
        : null;
    io?.observe(el);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [animate, clip, loops]);

  return (
    <pre
      ref={ref}
      aria-hidden="true"
      data-mascot={mood}
      data-size={props.size}
      data-animated={animate ? "" : undefined}
      className={props.className === undefined ? "mascot" : `mascot ${props.className}`}
    >
      {clip.frames[index] ?? clip.frames[0]}
    </pre>
  );
}
