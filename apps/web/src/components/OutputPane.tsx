import { type Background, toHtml, toText } from "@asciilab/engine";
import { TextAa } from "@phosphor-icons/react";
import { type CSSProperties, type JSX, useLayoutEffect, useRef } from "react";
import { getFrameVersion } from "../app/controller.ts";
import { FONT_STACKS, LINE_HEIGHT } from "../lib/measureFont.ts";
import { activeCells, activeColorMode, useAppStore } from "../state/store.ts";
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
    background: "repeating-conic-gradient(#d4d4d8 0 25%, #f4f4f5 0 50%) 0 0 / 16px 16px",
    color: "#161618",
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

/** Restart the develop animation only when these cells come from a new source frame. */
function markDevelop(out: HTMLElement, isNewSource: boolean): void {
  out.classList.remove(DEVELOP_CLASS);
  if (!isNewSource) return;
  void out.offsetWidth; // reflow so a back-to-back load replays the keyframes
  out.classList.add(DEVELOP_CLASS);
}

/** Centred plate; padding is part of the fit-to-width gutter in ImageWorkspace. */
const preClass =
  "mx-auto w-max p-3 lg:my-auto lg:p-4 rounded-10 whitespace-pre leading-[1.2] tracking-normal";

export function OutputPane(): JSX.Element {
  const cells = useAppStore(activeCells);
  const offerDemo = useAppStore((s) => s.tab === "image" && s.source === null);
  const plainText = useAppStore((s) => s.plainText);
  const colorMode = useAppStore(activeColorMode);
  const mode = useAppStore((s) => s.settings.options.mode);
  const background = useAppStore((s) => s.settings.options.background);
  const font = useAppStore((s) => s.settings.font);
  const fontSize = useAppStore((s) => s.settings.fontSize);
  const setSettings = useAppStore((s) => s.setSettings);
  const setRuntime = useAppStore((s) => s.setRuntime);
  const outRef = useRef<HTMLPreElement>(null);
  const plainRef = useRef<HTMLPreElement>(null);
  const seq = useRef(0);
  // Frame version the current art was rendered from; a source already on screen at mount is old.
  const shownVersion = useRef(getFrameVersion());

  useLayoutEffect(() => {
    const out = outRef.current;
    if (out === null) return;
    const text = cells === null ? "" : toText(cells);
    const cols = cells?.cols ?? 0;
    if (cells === null || colorMode === "none") fillRows(out, text, cols, "text");
    else fillRows(out, stripPreWrapper(toHtml(cells, { inline: true, colorMode })), cols, "html");
    if (plainRef.current !== null) fillRows(plainRef.current, text, cols, "text");
    if (cells === null) return;
    const version = getFrameVersion();
    markDevelop(out, version !== shownVersion.current);
    shownVersion.current = version;
    out.dataset.renderSeq = String(++seq.current);
  }, [cells, colorMode]);

  const plate: CSSProperties = {
    ...SURFACE[background],
    fontFamily: FONT_STACKS[font],
    fontSize: `${fontSize}px`,
  };
  const empty = cells === null && offerDemo;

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
            min={8}
            max={24}
            step={1}
            value={fontSize}
            aria-label={strings.output.fontSize}
            onChange={(e) => setSettings({ fontSize: Number(e.currentTarget.value) })}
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
        className="relative flex max-h-[78vh] min-h-[50vh] flex-col overflow-auto px-3 pt-17 pb-3 lg:min-h-[60vh] lg:px-8 lg:pb-8"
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
      </div>
    </section>
  );
}
