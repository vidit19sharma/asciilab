import { toAnsi, toHtml, toSvg, toText } from "@asciilab/engine";
import { CaretDown, Check } from "@phosphor-icons/react";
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
import { Button, type ButtonSize } from "./ui/Button.tsx";

type Format = "txt" | "ansi" | "html" | "svg" | "png";
const FORMATS: readonly Format[] = ["txt", "ansi", "html", "svg", "png"];
const SCALES: readonly PngScale[] = [1, 2, 4];

const itemClass =
  "flex h-9 items-center gap-2 rounded-10 px-2.5 text-left text-label text-text outline-none transition-colors duration-120 ease-out hover:bg-surface-2 focus-visible:bg-surface-2 aria-checked:bg-accent-soft";

/** Where the menu opens: below and right-aligned in the bar, or above a bottom-docked trigger. */
export type MenuPlacement = "below-end" | "above-start";
const PLACEMENT: Record<MenuPlacement, string> = {
  "below-end": "right-0 top-full mt-2 origin-top-right",
  "above-start": "left-0 bottom-full mb-2 origin-bottom-left",
};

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

export function DownloadMenu(props: {
  disabled: boolean;
  placement?: MenuPlacement;
  size?: ButtonSize;
  className?: string;
}): JSX.Element {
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
    <div ref={rootRef} className={`relative ${props.className ?? ""}`}>
      <Button
        ref={triggerRef}
        id="download-trigger"
        disabled={props.disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? "download-menu" : undefined}
        size={props.size ?? "sm"}
        className="w-full"
        onClick={() => setOpen(!open)}
      >
        {strings.export.download}
        <CaretDown size={16} weight="bold" aria-hidden="true" />
      </Button>
      {open && (
        <div
          ref={menuRef}
          id="download-menu"
          role="menu"
          aria-label={strings.export.downloadMenu}
          onKeyDown={onKeyDown}
          className={`anim-pop absolute z-30 flex min-w-52 flex-col rounded-14 border border-line bg-surface p-1 shadow-popover ${PLACEMENT[props.placement ?? "below-end"]}`}
        >
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={`${itemClass} font-mono`}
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
            className="mx-0 mt-1 mb-0 flex min-w-0 gap-1 border-0 border-t border-line px-0 pt-1 pb-0"
          >
            {SCALES.map((n) => (
              <button
                key={n}
                type="button"
                role="menuitemradio"
                aria-checked={scale === n}
                tabIndex={-1}
                className={`${itemClass} flex-1 justify-center text-readout`}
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
            className={`${itemClass} aria-checked:bg-transparent`}
            onClick={() => setTransparent(!transparent)}
          >
            <span
              aria-hidden="true"
              className={`grid size-5 place-items-center rounded-6 border ${transparent ? "border-accent bg-accent text-accent-ink" : "border-control"}`}
            >
              {transparent && <Check size={14} weight="bold" />}
            </span>
            {strings.export.transparent}
          </button>
        </div>
      )}
    </div>
  );
}
