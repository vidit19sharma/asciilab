import { type Background, toHtml, toText } from "@asciilab/engine";
import { TextAa } from "@phosphor-icons/react";
import { type CSSProperties, type JSX, useEffect, useLayoutEffect, useRef } from "react";
import { getFrameVersion } from "../app/controller.ts";
import { FONT_STACKS, LINE_HEIGHT } from "../lib/measureFont.ts";
import { StageMascot } from "../mascot/StageMascot.tsx";
import {
  activeCells,
  activeColorMode,
  appStore,
  BANNER_FONT_SIZE,
  useAppStore,
} from "../state/store.ts";
import { strings } from "../strings.ts";
import { Button } from "./ui/Button.tsx";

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

/** Centred plate; padding is part of the fit-to-width gutter in ImageWorkspace. */
const preClass =
  "mx-auto w-max p-3 lg:my-auto lg:p-4 rounded-10 whitespace-pre leading-[1.2] tracking-normal";

/** `banner` (/text): a short stage sized for a few rows, with its own preview font size. */
export type OutputVariant = "image" | "banner";

const SCROLLER: Record<OutputVariant, string> = {
  image: "max-h-[78vh] min-h-[50vh] lg:min-h-[60vh]",
  banner: "max-h-none min-h-[18rem] lg:min-h-[24rem]",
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
  const fontSize = useAppStore((s) =>
    isBanner ? s.settings.banner.fontSize : s.settings.fontSize,
  );
  const setSettings = useAppStore((s) => s.setSettings);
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
        <label className="flex items-center gap-2 text-text-2">
          <TextAa size={16} weight="bold" aria-hidden="true" />
          <input
            type="range"
            min={isBanner ? BANNER_FONT_SIZE.min : 8}
            max={isBanner ? BANNER_FONT_SIZE.max : 24}
            step={1}
            value={fontSize}
            aria-label={strings.output.fontSize}
            onChange={(e) => {
              const size = Number(e.currentTarget.value);
              const { banner } = appStore.getState().settings;
              setSettings(
                isBanner ? { banner: { ...banner, fontSize: size } } : { fontSize: size },
              );
            }}
            className="range w-20 sm:w-28"
          />
          <span className="w-9 text-readout text-text">{fontSize}px</span>
        </label>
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
