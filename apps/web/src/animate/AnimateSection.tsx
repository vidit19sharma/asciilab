import type { CellBuffer } from "@asciilab/engine";
import { type JSX, useEffect, useMemo, useRef, useState } from "react";
import { getFrame } from "../app/controller.ts";
import { useTheme } from "../app/theme.ts";
import { useMediaQuery, WIDE_QUERY } from "../app/useMediaQuery.ts";
import { GifChooser } from "../components/GifChooser.tsx";
import { animateDeps, useGifExport } from "../components/GifExport.tsx";
import { previewCells } from "../components/GifPreview.tsx";
import { ANIMATION_IDS, type AnimationId, availability } from "../export/gif/animations.ts";
import { gifCopy } from "../export/gif/copy.ts";
import { inksFor } from "../export/gif/palette.ts";
import { gifGridFits } from "../export/gif/plan.ts";
import { REDUCED_MOTION } from "../mascot/Mascot.tsx";
import {
  activeCells,
  activeColorMode,
  appStore,
  effectiveOptions,
  useAppStore,
} from "../state/store.ts";
import { AnimatePanel, type Scale } from "./AnimatePanel.tsx";
import { AnimateViewer } from "./AnimateViewer.tsx";
import { takeReveal } from "./reveal.ts";
import { useOnScreen } from "./useOnScreen.ts";

/**
 * Shimmer's four seed renders of `cells`, fetched the first time they are `wanted`; null until they
 * land. They stay with their art, so leaving Shimmer and coming back renders nothing again.
 */
function useSeeds(wanted: boolean, cells: CellBuffer | null): CellBuffer[] | null {
  const [got, setGot] = useState<{ cells: CellBuffer; seeds: CellBuffer[] } | null>(null);
  const seedsFor = useRef<CellBuffer | null>(null);
  seedsFor.current = got?.cells ?? null;
  useEffect(() => {
    const frame = getFrame();
    if (!wanted || frame === null || cells === null || seedsFor.current === cells) return;
    const ac = new AbortController();
    animateDeps
      .renderVariants(frame, effectiveOptions(appStore.getState()), cells.cols, ac.signal)
      .then((seeds) => {
        if (!ac.signal.aborted && seeds !== null) setGot({ cells, seeds });
      })
      .catch(() => undefined); // preview only: the still stays
    return () => ac.abort();
  }, [wanted, cells]);
  return wanted && got !== null && got.cells === cells ? got.seeds : null;
}

/**
 * "Animated GIF": the preview of the chosen animation on the current art, pixel for pixel the GIF,
 * beside the chooser, Size and Export. Answers `revealAnimate()`; raises the dock flag while its
 * viewer/panel grid is on screen.
 */
export function AnimateSection(): JSX.Element {
  // An empty /text input still renders one blank cell (renderBanner): no art to animate.
  const cells = useAppStore((s) => {
    const c = activeCells(s);
    return s.tab === "text" && c?.glyphs.every((g) => g === 0x20) ? null : c;
  });
  const colorMode = useAppStore(activeColorMode);
  const background = useAppStore((s) => effectiveOptions(s).background);
  const font = useAppStore((s) => s.settings.font);
  const fontSize = useAppStore((s) => s.settings.fontSize);
  const tab = useAppStore((s) => s.tab);
  const request = useAppStore((s) => s.animateRequest);
  const theme = useTheme().resolved;
  const wide = useMediaQuery(WIDE_QUERY);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const colour = colorMode !== "none";
  const hasSource = animateDeps.hasSource();
  const avail = (id: AnimationId) => availability(id, { colour, hasSource });
  const [picked, setPicked] = useState<AnimationId>("develop");
  // A pick that became unavailable (colour turned on, no photo) falls back to the first usable.
  const animation = avail(picked).ok
    ? picked
    : (ANIMATION_IDS.find((id) => avail(id).ok) ?? picked);
  const [scale, setScale] = useState<Scale>("1");
  const [playing, setPlaying] = useState(!reduced);
  const seeds = useSeeds(animation === "shimmer" && hasSource, cells);
  const gif = useGifExport();
  const sectionRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The action row sticks within the viewer/panel grid: the dock leaves as soon as it can stick.
  const gridRef = useRef<HTMLDivElement>(null);
  const inView = useOnScreen(gridRef, 0);
  const fits = cells === null || gifGridFits({ cols: cells.cols, rows: cells.rows });

  // biome-ignore lint/correctness/useExhaustiveDependencies: buildGifJob reads the look from the store snapshot; these are its rebuild triggers
  const job = useMemo(
    () =>
      cells === null
        ? null
        : animateDeps.buildJob(appStore.getState(), {
            animation,
            scale: scale === "2" ? 2 : 1,
            variants: seeds,
          }),
    [cells, colorMode, background, font, fontSize, theme, animation, scale, seeds],
  );
  const preview = useMemo(() => (cells === null ? null : previewCells(cells)), [cells]);
  const tileSeeds = useMemo(() => seeds?.map((v) => previewCells(v)) ?? null, [seeds]);

  useEffect(() => appStore.getState().setRuntime({ animateInView: inView }), [inView]);
  useEffect(() => () => appStore.getState().setRuntime({ animateInView: false }), []);

  // A reveal: the title under the header (instant under reduced motion), then the choice.
  useEffect(() => {
    if (request === 0 || !takeReveal()) return;
    titleRef.current?.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" });
    sectionRef.current
      ?.querySelector<HTMLElement>(
        `[role='radiogroup'][aria-label='${gifCopy.animation}'] [aria-checked='true']`,
      )
      ?.focus({ preventScroll: true });
  }, [request, reduced]);

  const empty = !fits
    ? gifCopy.reasons.size
    : tab === "text"
      ? gifCopy.empty.text
      : gifCopy.empty.image;
  return (
    <section ref={sectionRef} aria-labelledby="animate-title">
      <h2 ref={titleRef} id="animate-title" className="scroll-mt-20 text-h2">
        {gifCopy.title}
      </h2>
      <p className="mt-2 max-w-[52ch] text-body-lg text-pretty text-text-2">{gifCopy.lede}</p>
      <div
        ref={gridRef}
        className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6"
      >
        <AnimateViewer
          job={job}
          playing={playing}
          onPlayingChange={setPlaying}
          empty={empty}
          preparing={animation === "shimmer" && hasSource && seeds === null}
        />
        <AnimatePanel
          wide={wide}
          scale={scale}
          onScale={setScale}
          gif={gif}
          ready={cells !== null && fits}
          note={fits ? null : gifCopy.reasons.size}
          onExport={() =>
            void gif.start({ animation, scale: scale === "2" ? 2 : 1, variants: seeds })
          }
        >
          <GifChooser
            layout={wide ? "list" : "strip"}
            disabled={cells === null}
            value={animation}
            onChange={setPicked}
            availability={avail}
            preview={preview}
            variants={tileSeeds}
            inks={inksFor(background, theme)}
            colour={colour}
          />
        </AnimatePanel>
      </div>
    </section>
  );
}
