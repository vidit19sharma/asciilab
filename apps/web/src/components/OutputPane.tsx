import { type Background, toHtml, toText } from "@asciilab/engine";
import { Minus, Plus } from "@phosphor-icons/react";
import { type CSSProperties, type JSX, useEffect, useLayoutEffect, useRef, useState } from "react";
import { getFrameVersion } from "../app/controller.ts";
import {
  FIT_MAX,
  FIT_MIN,
  fitFontSize,
  measureStage,
  type StageBox,
  zoomStep,
} from "../lib/fit.ts";
import { FONT_STACKS, LINE_HEIGHT } from "../lib/measureFont.ts";
import { StageMascot } from "../mascot/StageMascot.tsx";
import { activeCells, activeColorMode, appStore, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Button, IconButton } from "./ui/Button.tsx";

/** `<pre class="asciilab">…</pre>` → `…` (the spans only). */
export function stripPreWrapper(html: string): string {
  const start = html.indexOf(">") + 1;
  const end = html.lastIndexOf("</pre>");
  return html.slice(start, end === -1 ? html.length : end);
}

/** The render's own background (it is part of the art and of every export), as a plate on the stage. */
const SURFACE: Record<Background, CSSProperties> = {
  dark: { background: "#000", color: "#e8e8ea" },
  light: { background: "#fff", color: "#161618" },
  transparent: {
    // Theme-aware tokens (index.css): a subtle dark checker on the dark UI, light on light.
    background:
      "repeating-conic-gradient(var(--plate-checker-a) 0 25%, var(--plate-checker-b) 0 50%) 0 0 / 16px 16px",
    color: "var(--plate-checker-text)",
  },
};

const CHUNK_ROWS = 100;
/** One-shot class that plays the "develop" keyframes (index.css) on a newly loaded source. */
export const DEVELOP_CLASS = "develop";

/**
 * Fill `pre` with `body` (rows joined by "\n") in blocks of CHUNK_ROWS rows that the browser
 * lays out only when scrolled into view: one 400×10 000 text node costs ~2 s of layout in
 * Chromium and ~4 s in WebKit, a few visible blocks cost milliseconds. textContent is unchanged.
 */
function fillRows(pre: HTMLElement, body: string, cols: number, kind: "text" | "html"): void {
  const rows = body === "" ? [] : body.split("\n");
  const blocks: HTMLDivElement[] = [];
  for (let i = 0; i < rows.length; i += CHUNK_ROWS) {
    const part = rows.slice(i, i + CHUNK_ROWS);
    const block = document.createElement("div");
    block.style.setProperty("content-visibility", "auto");
    block.style.setProperty(
      "contain-intrinsic-size",
      `auto ${cols}ch auto ${part.length * LINE_HEIGHT}em`,
    );
    const chunk = part.join("\n") + (i + CHUNK_ROWS < rows.length ? "\n" : "");
    if (kind === "html") block.innerHTML = chunk;
    else block.textContent = chunk;
    blocks.push(block);
  }
  pre.replaceChildren(...blocks);
}

/**
 * Replay the develop animation only for a genuinely new source frame; re-renders of the frame
 * already on screen (option changes, same-source re-renders) leave a running animation alone.
 */
export function markDevelop(out: HTMLElement, version: number, shown: number): void {
  if (version === shown) return;
  out.classList.remove(DEVELOP_CLASS);
  void out.offsetWidth; // reflow so a back-to-back load replays the keyframes
  out.classList.add(DEVELOP_CLASS);
  // Drop the class once played so later same-source renders find a plain plate.
  out.addEventListener("animationend", () => out.classList.remove(DEVELOP_CLASS), { once: true });
}

/** Centred plate (auto margins collapse to the top-left once zoomed art overflows the stage). */
const preClass =
  "m-auto w-max shrink-0 p-3 lg:p-4 rounded-10 whitespace-pre leading-[1.2] tracking-normal";

/** `banner` (/text): a short stage sized for a few rows. */
export type OutputVariant = "image" | "banner";

/** Fixed stage heights: the art is fitted to the stage, never the stage to the art. */
const SCROLLER: Record<OutputVariant, string> = {
  image: "h-[max(22rem,56svh)] lg:h-[max(28rem,70svh)]",
  banner: "h-[18rem] min-h-[18rem] lg:h-[24rem] lg:min-h-[24rem]",
};

export function OutputPane(props: { variant?: OutputVariant }): JSX.Element {
  const variant = props.variant ?? "image";
  const isBanner = variant === "banner";
  const cells = useAppStore(activeCells);
  const offerDemo = useAppStore((s) => s.tab === "image" && s.source === null);
  const plainText = useAppStore((s) => s.plainText);
  const mode = useAppStore((s) => s.settings.options.mode);
  const background = useAppStore((s) => s.settings.options.background);
  const font = useAppStore((s) => s.settings.font);
  const base = useAppStore((s) => s.settings.fontSize);
  const zoom = useAppStore((s) => s.zoom);
  const setZoom = useAppStore((s) => s.setZoom);
  const [box, setBox] = useState<StageBox>({ w: 0, h: 0, advance: 0.6 });
  const setRuntime = useAppStore((s) => s.setRuntime);
  // /text placeholder: Glyph waits on an empty banner field.
  const bannerEmpty = useAppStore((s) => isBanner && s.settings.banner.text.trim() === "");
  const outRef = useRef<HTMLPreElement>(null);
  const plainRef = useRef<HTMLPreElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  // Frame version the current art was rendered from; a source already on screen at mount is old.
  const shownVersion = useRef(getFrameVersion());

  useLayoutEffect(() => {
    const out = outRef.current;
    if (out === null) return;
    const text = cells === null ? "" : toText(cells);
    // Widest row, not `cols`: rows end trimmed, and an intrinsic size wider than the laid-out
    // text makes the centred plate shrink (a layout shift) once its blocks render.
    const cols = text === "" ? 0 : Math.max(...text.split("\n").map((r) => r.length));
    // Paint on new cells only: every colour-mode change triggers a re-render, so reacting to it
    // here would first repaint the stale buffer, then paint again when the new cells land.
    const colorMode = activeColorMode(appStore.getState());
    if (cells === null || colorMode === "none") fillRows(out, text, cols, "text");
    else fillRows(out, stripPreWrapper(toHtml(cells, { inline: true, colorMode })), cols, "html");
    if (plainRef.current !== null) fillRows(plainRef.current, text, cols, "text");
    if (cells === null) return;
    const version = getFrameVersion();
    markDevelop(out, version, shownVersion.current);
    shownVersion.current = version;
    out.dataset.renderSeq = String(++seq.current);
  }, [cells]);

  // Banner: fade the right edge while art is clipped there (a cue that the stage scrolls).
  useEffect(() => {
    const el = scrollerRef.current;
    if (!isBanner || el === null) return;
    const update = (): void => {
      el.toggleAttribute("data-overflow", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    // The plates are w-max: observing them catches new art, font size and plain-text toggles.
    for (const n of [el, outRef.current, plainRef.current]) if (n !== null) ro?.observe(n);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [isBanner]);

  // Re-measure the stage on resize, on a preview-font change and once web fonts finish loading.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    const pre = outRef.current;
    if (el === null || pre === null) return;
    const update = (): void => {
      const next = measureStage(el, pre, FONT_STACKS[font]);
      setBox((b) => (b.w === next.w && b.h === next.h && b.advance === next.advance ? b : next));
    };
    update();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    const fonts = typeof document.fonts === "object" ? document.fonts : null;
    fonts?.addEventListener("loadingdone", update);
    return () => {
      ro?.disconnect();
      fonts?.removeEventListener("loadingdone", update);
    };
  }, [font]);

  const fitPx =
    box.w > 0 && box.h > 0
      ? fitFontSize({
          availW: box.w,
          availH: box.h,
          cols: cells?.cols ?? 0,
          rows: cells?.rows ?? 0,
          advance: box.advance,
          lineHeight: LINE_HEIGHT,
          min: FIT_MIN,
          max: FIT_MAX,
        })
      : base;
  const fontSize = zoom === "fit" ? fitPx : (base * zoom) / 100;
  const pct = Math.round((fontSize / base) * 100);
  const plate: CSSProperties = {
    ...SURFACE[background],
    fontFamily: FONT_STACKS[font],
    fontSize: `${fontSize}px`,
  };
  // An empty /text field hides both plates too, so no black square sits in Glyph's belly.
  const empty = (cells === null && offerDemo) || bannerEmpty;
  const showMascot = isBanner ? bannerEmpty : cells === null;

  return (
    <section
      aria-label="Output"
      className="stage relative min-w-0 overflow-hidden rounded-20 outline-offset-[-2px] group-data-dragover/drop:outline-2 group-data-dragover/drop:outline-accent"
    >
      <div className="material-bar absolute top-3 right-3 z-10 flex h-11 items-center gap-1 rounded-full border border-line pr-1 pl-3">
        <fieldset aria-label={strings.zoom.group} className="flex items-center">
          <IconButton
            id="zoom-out"
            size="sm"
            label={strings.zoom.out}
            icon={<Minus size={16} weight="bold" aria-hidden="true" />}
            onClick={() => setZoom(zoomStep(pct, -1))}
            className="rounded-full"
          />
          <span className="w-11 text-center text-readout text-text">
            {strings.zoom.readout(pct)}
          </span>
          <IconButton
            id="zoom-in"
            size="sm"
            label={strings.zoom.in}
            icon={<Plus size={16} weight="bold" aria-hidden="true" />}
            onClick={() => setZoom(zoomStep(pct, 1))}
            className="rounded-full"
          />
          <Button
            id="zoom-fit"
            variant="ghost"
            aria-pressed={zoom === "fit"}
            aria-label={strings.zoom.fitLabel}
            onClick={() => setZoom("fit")}
            className="rounded-full aria-pressed:bg-accent-soft aria-pressed:text-text"
          >
            {strings.zoom.fit}
          </Button>
        </fieldset>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-line-strong" />
        <Button
          variant="ghost"
          aria-pressed={plainText}
          onClick={() => setRuntime({ plainText: !plainText })}
          className="rounded-full aria-pressed:bg-accent-soft aria-pressed:text-text"
        >
          {strings.output.plainText}
        </Button>
      </div>
      <div
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users must be able to scroll wide output (WCAG 2.1.1, axe scrollable-region-focusable)
        tabIndex={0}
        ref={scrollerRef}
        data-variant={variant}
        className={`overflow-fade relative flex ${SCROLLER[variant]} flex-col overflow-auto px-3 pt-17 pb-3 lg:px-8 lg:pb-8`}
      >
        <pre
          id="output"
          ref={outRef}
          role="img"
          aria-label={strings.output.ariaLabel(cells?.cols ?? 0, cells?.rows ?? 0)}
          data-mode={mode}
          hidden={plainText || empty}
          className={preClass}
          style={plate}
        />
        <pre
          ref={plainRef}
          hidden={!plainText || empty}
          className={`${preClass} select-text`}
          style={plate}
        />
        {empty && <div aria-hidden="true" className="stage-dots absolute inset-0" />}
        {showMascot && <StageMascot banner={isBanner} />}
      </div>
    </section>
  );
}
