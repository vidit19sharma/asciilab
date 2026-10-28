import { toAnsi, toHtml, toSvg, toText } from "@asciilab/engine";
import { type JSX, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { downloadBlob, downloadText } from "../export/download.ts";
import { exportBaseName, exportFileName } from "../export/filename.ts";
import { documentStyle, wrapHtmlDocument } from "../export/html.ts";
import { decidePngExport, type PngScale, planRaster, rasterizePng } from "../export/rasterize.ts";
import { FONT_STACKS, getMeasureCtx, measureCell } from "../lib/measureFont.ts";
import {
  activeBaseName,
  activeCells,
  activeColorMode,
  appStore,
  effectiveOptions,
} from "../state/store.ts";
import { strings } from "../strings.ts";
import { buttonClass } from "./OutputPane.tsx";

type Format = "txt" | "ansi" | "html" | "svg" | "png";
const FORMATS: readonly Format[] = ["txt", "ansi", "html", "svg", "png"];
const SCALES: readonly PngScale[] = [1, 2, 4];

const itemClass =
  "h-8 px-3 text-left font-mono text-[11px] uppercase tracking-[0.08em] text-text rounded-sm hover:bg-line focus-visible:bg-line outline-none aria-checked:text-accent";

async function download(
  format: Format,
  png: { scale: PngScale; transparent: boolean },
): Promise<void> {
  const s = appStore.getState();
  const cells = activeCells(s);
  if (cells === null) return;
  const eff = effectiveOptions(s);
  const colorMode = activeColorMode(s);
  const fontFamily = FONT_STACKS[s.settings.font];
  const { fontSize } = s.settings;
  const name = exportFileName(exportBaseName(activeBaseName(s)), format);
  switch (format) {
    case "txt":
      return downloadText(toText(cells), name, "text/plain");
    case "ansi":
      return downloadText(toAnsi(cells, { depth: eff.colorDepth, colorMode }), name, "text/plain");
    case "html": {
      const inner = toHtml(cells, { inline: true, colorMode });
      return downloadText(
        wrapHtmlDocument(inner, documentStyle(eff.background, fontFamily)),
        name,
        "text/html",
      );
    }
    case "svg": {
      const ctx = getMeasureCtx();
      if (ctx === null) return;
      const m = measureCell(ctx, fontFamily, fontSize);
      const svg = toSvg(cells, {
        fontFamily,
        fontSize,
        cellW: m.w,
        cellH: m.h,
        background: eff.background,
        colorMode,
      });
      return downloadText(svg, name, "image/svg+xml");
    }
    case "png": {
      const ctx = getMeasureCtx();
      if (ctx === null) return;
      const m = measureCell(ctx, fontFamily, fontSize);
      const plan = planRaster(cells.cols, cells.rows, { cellW: m.w, cellH: m.h }, png.scale);
      const decision = decidePngExport(plan);
      switch (decision.kind) {
        case "tooLarge":
          return s.setRuntime({ notice: strings.notices.pngTooLarge });
        case "clamped":
          s.setRuntime({ notice: strings.notices.pngClamped(decision.scale) });
          break;
        case "ok":
          break;
        default: {
          const unreachable: never = decision;
          throw new Error(`unknown decision ${String(unreachable)}`);
        }
      }
      try {
        const { blob } = await rasterizePng(cells, {
          fontFamily,
          fontSize,
          scale: png.scale,
          background: eff.background,
          transparent: png.transparent,
          colorMode,
        });
        return downloadBlob(blob, name);
      } catch (err) {
        if (import.meta.env.DEV) console.error(err);
        return s.setRuntime({ notice: strings.notices.pngTooLarge });
      }
    }
    default: {
      const unreachable: never = format;
      throw new Error(`unknown format ${String(unreachable)}`);
    }
  }
}

const menuItems = (menu: HTMLElement | null): HTMLElement[] =>
  Array.from(menu?.querySelectorAll<HTMLElement>("[role^='menuitem']") ?? []);

export function DownloadMenu(props: { disabled: boolean }): JSX.Element {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState<PngScale>(1);
  const [transparent, setTransparent] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuItems(menuRef.current)[0]?.focus();
    const onDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && !rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function close(): void {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const list = menuItems(menuRef.current);
    const active = document.activeElement;
    const at = active instanceof HTMLElement ? list.indexOf(active) : -1;
    const move = (to: number): void => {
      e.preventDefault();
      list[(to + list.length) % list.length]?.focus();
    };
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown") move(at + 1);
    else if (e.key === "ArrowUp") move(at - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(list.length - 1);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        id="download-trigger"
        type="button"
        disabled={props.disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? "download-menu" : undefined}
        className={buttonClass}
        onClick={() => setOpen(!open)}
      >
        {strings.export.download} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div
          ref={menuRef}
          id="download-menu"
          role="menu"
          aria-label={strings.export.downloadMenu}
          onKeyDown={onKeyDown}
          className="absolute left-0 top-full mt-1 z-20 flex flex-col min-w-48 p-1 bg-surface border border-line rounded-sm"
        >
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={itemClass}
              onClick={() => {
                close();
                download(f, { scale, transparent }).catch((err: unknown) => {
                  if (import.meta.env.DEV) console.error(err);
                });
              }}
            >
              .{f}
            </button>
          ))}
          <fieldset
            aria-label={strings.export.pngScale}
            className="flex gap-1 mx-0 mb-0 mt-1 px-0 pb-0 pt-1 min-w-0 border-0 border-t border-line"
          >
            {SCALES.map((n) => (
              <button
                key={n}
                type="button"
                role="menuitemradio"
                aria-checked={scale === n}
                tabIndex={-1}
                className={`${itemClass} flex-1 text-center`}
                onClick={() => setScale(n)}
              >
                {n}×
              </button>
            ))}
          </fieldset>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={transparent}
            tabIndex={-1}
            className={`${itemClass} normal-case tracking-normal`}
            onClick={() => setTransparent(!transparent)}
          >
            <span aria-hidden="true">{transparent ? "☑" : "☐"} </span>
            {strings.export.transparent}
          </button>
        </div>
      )}
    </div>
  );
}
