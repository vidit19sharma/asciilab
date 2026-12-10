import { Pause, Play } from "@phosphor-icons/react";
import {
  type JSX,
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "../../components/ui/Button.tsx";
import { strings } from "../../strings.ts";
import { eyebrowClass } from "./HomeHero.tsx";
import { colsOf, HOME_MODES, type HomeMode, STRIP_COLS } from "./modes.ts";
import type { HomeRenders } from "./useHomeRenders.ts";

/** True while `el` intersects the viewport; false until the first entry, so the strip starts paused. */
function useInView(el: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (node === null) return;
    const io = new IntersectionObserver((entries) => {
      const last = entries.at(-1);
      if (last !== undefined) setInView(last.isIntersecting);
    });
    io.observe(node);
    return () => io.disconnect();
  }, [el]);
  return inView;
}

/** Running `translateX` of the track (matrix `e`); 0 for `none`. */
function translateXOf(el: HTMLElement): number {
  const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(el).transform);
  return m === null ? 0 : Number(m[1]?.split(",")[4] ?? 0);
}

/** Seek the marquee to the browsed offset, so resuming starts where the user left it. */
function resumeFrom(track: HTMLElement, left: number): void {
  // Always seek, even at 0: "browsed back to the start" is not "nothing browsed" (Home after a pause).
  const anim = track
    .getAnimations?.()
    .find((a) => (a as CSSAnimation).animationName === "home-marquee");
  const duration = Number(anim?.effect?.getTiming().duration);
  const cycle = track.scrollWidth / 2; // one five-tile copy: the −50 % distance
  if (anim === undefined || !(duration > 0) || !(cycle > 0)) return; // reduced motion: no animation
  anim.currentTime = ((left % cycle) / cycle) * duration;
}

/**
 * While browsing (focused or paused) the strip is a native scroller: the frozen marquee offset is
 * handed over to `scrollLeft` in one frame, so pausing never jumps; leaving hands it back to the animation.
 */
function useBrowsing(
  strip: RefObject<HTMLElement | null>,
  track: RefObject<HTMLElement | null>,
  on: boolean,
): void {
  useLayoutEffect(() => {
    const s = strip.current;
    const t = track.current;
    if (s === null || t === null) return;
    // Snap only after the user scrolls: snapping the handed-over offset would itself be the jump.
    delete s.dataset.snap;
    delete s.dataset.to;
    if (on) {
      const x = translateXOf(t);
      // `!important`: a running animation outranks a normal inline declaration.
      t.style.setProperty("transform", "none", "important");
      s.scrollLeft = -x;
    } else {
      resumeFrom(t, s.scrollLeft);
      t.style.removeProperty("transform");
      s.scrollLeft = 0;
    }
  }, [strip, track, on]);
}

/** Keyboard focus only: a mouse click still pauses (`:focus-within`) but does not turn it into a scroller. */
function focusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true; // engines without `:focus-visible` support
  }
}

/** Arrow keys step one tile pitch, Home/End jump to the ends; other keys keep native scrolling. */
function onStripKey(e: KeyboardEvent<HTMLElement>): void {
  const s = e.currentTarget;
  const pitch = s.querySelector("li")?.offsetWidth ?? 0;
  const step = { ArrowRight: pitch, ArrowLeft: -pitch }[e.key];
  const to = { Home: 0, End: s.scrollWidth }[e.key];
  if (step === undefined && to === undefined) return;
  e.preventDefault();
  s.dataset.snap = "";
  // Step from where a smooth scroll in flight is heading, not from mid-flight: from there the
  // mandatory snap would round a quick second press back down, so it would be lost.
  const from = Number(s.dataset.to ?? s.scrollLeft);
  const left = Math.max(0, Math.min(to ?? from + (step ?? 0), s.scrollWidth - s.clientWidth));
  s.dataset.to = String(left);
  s.scrollTo({ left, behavior: "smooth" });
}

/** The pending key target is spent once the scroll settles or the user scrolls by other means. */
function clearTarget(e: { currentTarget: HTMLElement }): void {
  delete e.currentTarget.dataset.to;
}

/** One strip tile: dimmed demo image until its render lands, then the ASCII; caption below (§6.2). */
function Tile(props: { id: HomeMode; renders: HomeRenders; dup: boolean }): JSX.Element {
  const copy = strings.home.modes[props.id];
  const text = props.renders.modes[props.id];
  return (
    <li
      data-mode={props.id}
      data-dup={props.dup ? "" : undefined}
      aria-hidden={props.dup ? true : undefined}
      className="shrink-0"
    >
      <figure>
        <div className="art-frame home-tile-frame" style={{ "--ar": props.renders.aspect ?? 1 }}>
          <div
            className="art-box"
            style={{ "--cols": text === undefined ? STRIP_COLS : colsOf(text) }}
          >
            {text === undefined ? (
              <img src={props.renders.src} alt="" decoding="async" className="opacity-40" />
            ) : (
              <pre aria-hidden="true">{text}</pre>
            )}
          </div>
        </div>
        <figcaption className="mt-4 flex w-0 min-w-full flex-col gap-1">
          <span className="text-label text-text">{copy.name}</span>
          <span className="text-caption text-pretty text-text-2">{copy.body}</span>
        </figcaption>
      </figure>
    </li>
  );
}

/** Five modes as a slow, pausable film strip (spec §6). */
export function HomeModes(props: { renders: HomeRenders; reduced: boolean }): JSX.Element {
  const h = strings.home;
  const strip = useRef<HTMLElement>(null);
  const visible = useInView(strip);
  const track = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(false);
  const [focused, setFocused] = useState(false);
  const browsing = !props.reduced && (focused || paused);
  useBrowsing(strip, track, browsing);
  // Under motion the five tiles render twice for a seamless −50 % loop; reduced motion: one copy (D26).
  const copies = props.reduced ? [false] : [false, true];
  return (
    <section aria-labelledby="home-modes" className="pt-16 md:pt-24">
      <div className="mx-auto flex max-w-[1200px] items-end justify-between gap-6 px-4 md:px-6">
        <div className="min-w-0">
          <p className={eyebrowClass}>{h.modesEyebrow}</p>
          <h2 id="home-modes" className="mt-3 text-h2 text-balance">
            {h.modesTitle}
          </h2>
        </div>
        {/* WCAG 2.2.2: the page's only auto-moving content gets a pause control (D24: no aria-pressed). */}
        {props.reduced ? null : (
          <Button size="md" className="shrink-0" onClick={() => setPaused((p) => !p)}>
            {paused ? (
              <Play size={16} weight="bold" aria-hidden="true" />
            ) : (
              <Pause size={16} weight="bold" aria-hidden="true" />
            )}
            {paused ? h.play : h.pause}
          </Button>
        )}
      </div>
      <section
        ref={strip}
        aria-label={h.modesStrip}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: focus pauses the strip and makes it the keyboard scroller (D27)
        tabIndex={0}
        data-strip=""
        data-visible={visible ? "" : undefined}
        data-paused={paused ? "" : undefined}
        data-browsing={browsing ? "" : undefined}
        onFocus={(e) => {
          if (e.target === e.currentTarget) setFocused(focusVisible(e.currentTarget));
        }}
        onBlur={() => setFocused(false)}
        onKeyDown={onStripKey}
        onScrollEnd={clearTarget}
        onWheel={clearTarget}
        onTouchStart={(e) => {
          clearTarget(e);
          e.currentTarget.dataset.snap = "";
        }}
        className="home-strip mt-10"
      >
        <ul ref={track} className="home-strip-track">
          {copies.flatMap((dup) =>
            HOME_MODES.map((m) => (
              <Tile key={dup ? `${m.id}-dup` : m.id} id={m.id} renders={props.renders} dup={dup} />
            )),
          )}
        </ul>
      </section>
    </section>
  );
}
