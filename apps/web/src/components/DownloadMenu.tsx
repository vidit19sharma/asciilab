import { toAnsi, toHtml, toSvg, toText } from "@asciilab/engine";
import { CaretDown, Check } from "@phosphor-icons/react";
import {
  type JSX,
  type KeyboardEvent,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { currentTheme } from "../app/theme.ts";
import { useMediaQuery } from "../app/useMediaQuery.ts";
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

export type Format = "txt" | "ansi" | "html" | "svg" | "png" | "gif";
export const FORMATS: readonly Format[] = ["txt", "ansi", "html", "svg", "png", "gif"];
const SCALES: readonly PngScale[] = [1, 2, 4];

const itemClass =
  "flex min-h-11 items-center gap-2 rounded-10 px-2.5 text-left text-label whitespace-nowrap text-text outline-none transition-[background-color,scale] duration-120 ease-out hover:bg-line-strong focus-visible:bg-line-strong active:scale-[.97] aria-checked:bg-accent-soft";

/** Phones: the options live in a bottom sheet (vaul, loaded as its own chunk) instead of a popover. */
const COMPACT_QUERY = "(max-width: 767px)";
const Sheet = lazy(() => import("./ui/Sheet.tsx").then((m) => ({ default: m.Sheet })));
/** `.gif` opens a chooser (its own chunk); hovering or focusing the row starts loading it. */
const loadGifDialog = () => import("./GifDialog.tsx");
const GifDialog = lazy(() => loadGifDialog().then((m) => ({ default: m.GifDialog })));
const preloadGif = (): void => void loadGifDialog().catch(() => undefined);

/** Where the menu opens: below and right-aligned in the bar, or above a bottom-docked trigger. */
export type MenuPlacement = "below-end" | "above-start";
const PLACEMENT: Record<MenuPlacement, string> = {
  "below-end": "right-0 top-full mt-2 origin-top-right",
  "above-start": "left-0 bottom-full mb-2 origin-bottom-left",
};

async function download(
  format: Exclude<Format, "gif">,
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
        wrapHtmlDocument(inner, documentStyle(eff.background, fontFamily, currentTheme())),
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
          theme: currentTheme(),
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

/** Arrow/Home/End roving focus across the menu's items; Escape and Tab are the caller's. */
function moveFocus(e: KeyboardEvent<HTMLDivElement>, menu: HTMLElement | null): boolean {
  const list = menuItems(menu);
  const active = document.activeElement;
  const at = active instanceof HTMLElement ? list.indexOf(active) : -1;
  const to: Readonly<Record<string, number>> = {
    ArrowDown: at + 1,
    ArrowUp: at - 1,
    Home: 0,
    End: list.length - 1,
  };
  const next = to[e.key];
  if (next === undefined) return false;
  e.preventDefault();
  list[(next + list.length) % list.length]?.focus();
  return true;
}

interface MenuState {
  scale: PngScale;
  setScale(n: PngScale): void;
  transparent: boolean;
  setTransparent(t: boolean): void;
}

/** The menu's rows. `tabbable` makes every row a Tab stop (inside the sheet's focus trap). */
function MenuItems(props: {
  state: MenuState;
  tabbable: boolean;
  onPick(format: Format): void;
}): ReactNode {
  const { scale, setScale, transparent, setTransparent } = props.state;
  const tabIndex = props.tabbable ? 0 : -1;
  return (
    <>
      {FORMATS.map((f) => (
        <button
          key={f}
          type="button"
          role="menuitem"
          tabIndex={tabIndex}
          className={`${itemClass} font-mono`}
          onPointerEnter={f === "gif" ? preloadGif : undefined}
          onFocus={f === "gif" ? preloadGif : undefined}
          onClick={() => props.onPick(f)}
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
            tabIndex={tabIndex}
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
        tabIndex={tabIndex}
        className={`${itemClass} aria-checked:bg-transparent`}
        onClick={() => setTransparent(!transparent)}
      >
        <span
          aria-hidden="true"
          className={`grid size-5 shrink-0 place-items-center rounded-6 border ${transparent ? "border-accent bg-accent text-accent-ink" : "border-control"}`}
        >
          {transparent && <Check size={14} weight="bold" />}
        </span>
        {strings.export.transparent}
      </button>
    </>
  );
}

export function DownloadMenu(props: {
  disabled: boolean;
  placement?: MenuPlacement;
  size?: ButtonSize;
  className?: string;
}): JSX.Element {
  const compact = useMediaQuery(COMPACT_QUERY);
  const [open, setOpen] = useState(false);
  // The desktop popover stays mounted (data-state="closed") until its exit animation ends.
  const [mounted, setMounted] = useState(false);
  const [scale, setScale] = useState<PngScale>(1);
  const [transparent, setTransparent] = useState(false);
  // null until first opened; then it stays mounted so closing can animate out.
  const [gifOpen, setGifOpen] = useState<boolean | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const state: MenuState = { scale, setScale, transparent, setTransparent };

  useEffect(() => {
    if (!open || compact) return;
    setMounted(true);
    menuItems(menuRef.current)[0]?.focus();
    const onDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && !rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, compact]);

  function close(): void {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function pick(format: Format): void {
    close();
    if (format === "gif") {
      setGifOpen(true);
      return;
    }
    download(format, { scale, transparent }).catch((err: unknown) => {
      if (import.meta.env.DEV) console.error(err);
    });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    if (moveFocus(e, menuRef.current)) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") setOpen(false);
  }

  const showPopover = !compact && (open || mounted);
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
        className={`w-full ${compact ? "px-3!" : ""}`}
        onClick={() => setOpen(!open)}
      >
        {strings.export.download}
        {/* A sheet is not a dropdown: the disclosure caret belongs to the anchored popover only. */}
        {!compact && <CaretDown size={16} weight="bold" aria-hidden="true" />}
      </Button>
      {showPopover && (
        <div
          ref={menuRef}
          id="download-menu"
          role="menu"
          aria-label={strings.export.downloadMenu}
          data-state={open ? "open" : "closed"}
          inert={!open}
          onKeyDown={onKeyDown}
          onAnimationEnd={() => {
            if (!open) setMounted(false);
          }}
          className={`anim-pop absolute z-30 flex min-w-60 flex-col rounded-14 border border-line bg-surface p-1 shadow-popover ${PLACEMENT[props.placement ?? "below-end"]}`}
        >
          <MenuItems state={state} tabbable={false} onPick={pick} />
        </div>
      )}
      {compact && (
        <Suspense fallback={null}>
          <Sheet
            open={open}
            onOpenChange={setOpen}
            title={strings.export.download}
            snapPoints={null}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              triggerRef.current?.focus();
            }}
          >
            <div
              ref={menuRef}
              id="download-menu"
              role="menu"
              aria-label={strings.export.downloadMenu}
              onKeyDown={(e) => moveFocus(e, menuRef.current)}
              className="flex flex-col px-3"
            >
              <MenuItems state={state} tabbable onPick={pick} />
            </div>
          </Sheet>
        </Suspense>
      )}
      {gifOpen !== null && (
        <Suspense fallback={null}>
          <GifDialog
            open={gifOpen}
            compact={compact}
            onOpenChange={setGifOpen}
            returnFocus={triggerRef}
          />
        </Suspense>
      )}
    </div>
  );
}
