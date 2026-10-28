import { type Background, toHtml, toText } from "@asciilab/engine";
import { type CSSProperties, type JSX, useLayoutEffect, useRef } from "react";
import { loadDemo } from "../app/controller.ts";
import { FONT_STACKS, LINE_HEIGHT } from "../lib/measureFont.ts";
import { activeCells, activeColorMode, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";

/** `<pre class="asciilab">…</pre>` → `…` (the spans only). */
export function stripPreWrapper(html: string): string {
  const start = html.indexOf(">") + 1;
  const end = html.lastIndexOf("</pre>");
  return html.slice(start, end === -1 ? html.length : end);
}

export const buttonClass =
  "h-8 px-3 font-mono text-[11px] uppercase tracking-[0.08em] rounded-sm border border-line text-text hover:border-line-strong disabled:opacity-50";

const SURFACE: Record<Background, CSSProperties> = {
  dark: { background: "#000", color: "#e8e8ea" },
  light: { background: "#fff", color: "#161618" },
  transparent: {
    background: "repeating-conic-gradient(#d4d4d8 0 25%, #f4f4f5 0 50%) 0 0 / 16px 16px",
    color: "#161618",
  },
};

const CHUNK_ROWS = 100;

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

const preClass = "m-0 p-6 w-max min-w-full whitespace-pre leading-[1.2] tracking-normal";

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

  useLayoutEffect(() => {
    const out = outRef.current;
    if (out === null) return;
    const text = cells === null ? "" : toText(cells);
    const cols = cells?.cols ?? 0;
    if (cells === null || colorMode === "none") fillRows(out, text, cols, "text");
    else fillRows(out, stripPreWrapper(toHtml(cells, { inline: true, colorMode })), cols, "html");
    if (plainRef.current !== null) fillRows(plainRef.current, text, cols, "text");
    if (cells !== null) out.dataset.renderSeq = String(++seq.current);
  }, [cells, colorMode]);

  const fontStyle: CSSProperties = { fontFamily: FONT_STACKS[font], fontSize: `${fontSize}px` };
  const empty = cells === null && offerDemo;

  return (
    <section aria-label="Output" className="flex flex-col min-w-0 border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-4 px-3 py-2 border-b border-line">
        <label className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
          <span aria-hidden="true" className="normal-case">
            Aa
          </span>
          <input
            type="range"
            min={8}
            max={24}
            step={1}
            value={fontSize}
            aria-label={strings.output.fontSize}
            onChange={(e) => setSettings({ fontSize: Number(e.currentTarget.value) })}
            className="w-28 accent-accent"
          />
          <span className="w-8 normal-case tabular-nums">{fontSize}px</span>
        </label>
        <button
          type="button"
          aria-pressed={plainText}
          onClick={() => setRuntime({ plainText: !plainText })}
          className={`${buttonClass} ml-auto aria-pressed:border-accent aria-pressed:text-accent`}
        >
          {strings.output.plainText}
        </button>
      </div>
      <div
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users must be able to scroll wide output (WCAG 2.1.1, axe scrollable-region-focusable)
        tabIndex={0}
        className="relative overflow-auto max-h-[70vh] min-h-64"
        style={SURFACE[background]}
      >
        <pre
          id="output"
          ref={outRef}
          role="img"
          aria-label={strings.output.ariaLabel(cells?.cols ?? 0, cells?.rows ?? 0)}
          data-mode={mode}
          hidden={plainText}
          className={preClass}
          style={fontStyle}
        />
        <pre
          ref={plainRef}
          hidden={!plainText}
          className={`${preClass} select-text`}
          style={fontStyle}
        />
        {empty && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-bg text-muted font-mono text-sm">
            <p>{strings.output.empty}</p>
            <button type="button" className={buttonClass} onClick={() => void loadDemo()}>
              {strings.output.loadDemo}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
