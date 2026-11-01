import { Pause, Play } from "@phosphor-icons/react";
import { type JSX, type RefObject, useEffect, useRef, useState } from "react";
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
  const [paused, setPaused] = useState(false);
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
        // biome-ignore lint/a11y/noNoninteractiveTabindex: focus pauses the strip; under reduced motion it is the keyboard scroller (D27)
        tabIndex={0}
        data-strip=""
        data-visible={visible ? "" : undefined}
        data-paused={paused ? "" : undefined}
        className="home-strip mt-10"
      >
        <ul className="home-strip-track">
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
