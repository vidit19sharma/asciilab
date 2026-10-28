import { SlidersHorizontal } from "@phosphor-icons/react";
import { type JSX, lazy, Suspense, useEffect, useState } from "react";
import { hasFrame, loadBlob, loadDemo } from "../app/controller.ts";
import { useMediaQuery } from "../app/useMediaQuery.ts";
import { useRenderLoop } from "../app/useRenderLoop.ts";
import { Controls, useCalibration } from "../components/Controls/Controls.tsx";
import { Dropzone } from "../components/Dropzone.tsx";
import { ExportBar } from "../components/ExportBar.tsx";
import { OutputPane } from "../components/OutputPane.tsx";
import { SourcePanel } from "../components/SourcePanel.tsx";
import { StatusLine } from "../components/StatusLine.tsx";
import { Button } from "../components/ui/Button.tsx";
import { FONT_STACKS, fitColumns, getMeasureCtx, measureCell } from "../lib/measureFont.ts";
import { appStore } from "../state/store.ts";
import { useUrlSync } from "../state/urlState.ts";
import { strings } from "../strings.ts";

/** The demo autoloads once per page load, so "Clear" sticks across tab switches. */
let demoRequested = false;
/** Default columns are fitted to the output pane once per page load, never again. */
let colsFitted = false;
/** Room for a classic (non-overlay) vertical scrollbar in the output scroller. */
const SCROLLBAR_PX = 16;

/** Horizontal padding of `el` in px (the scroller and the plate pad differently per breakpoint). */
function padX(el: Element): number {
  const cs = getComputedStyle(el);
  return Number.parseFloat(cs.paddingLeft) + Number.parseFloat(cs.paddingRight);
}
/** Phones only: vaul and the sheet load as their own chunk, off the desktop critical path. */
const Sheet = lazy(() => import("../components/ui/Sheet.tsx").then((m) => ({ default: m.Sheet })));

/** Inspector beside the stage from here up; below it the controls live in a bottom sheet. */
export const WIDE_QUERY = "(min-width: 1024px)";

/** Without a `c` URL param, make the default column count fit the pane at the current font. */
function fitDefaultCols(): void {
  if (colsFitted) return;
  colsFitted = true;
  const out = document.getElementById("output");
  const pane = out?.parentElement;
  if (out == null || pane == null || pane.clientWidth === 0) return; // no layout (jsdom)
  if (new URLSearchParams(window.location.search).has("c")) return;
  const { settings, setRuntime, setOptions } = appStore.getState();
  const ctx = getMeasureCtx();
  const px = settings.fontSize;
  // Every supported monospace face advances ~0.6em, so the fallback is the measured value too.
  const cellW = ctx === null ? px * 0.6 : measureCell(ctx, FONT_STACKS[settings.font], px).w;
  const cols = fitColumns(pane.clientWidth - padX(pane) - padX(out) - SCROLLBAR_PX, cellW);
  setRuntime({ defaultCols: cols });
  setOptions({ cols });
}

export function ImageWorkspace(): JSX.Element {
  useRenderLoop();
  useUrlSync();
  // Here rather than in Controls: on phones the controls mount only while the sheet is open.
  useCalibration();
  const wide = useMediaQuery(WIDE_QUERY);
  const [sheetOpen, setSheetOpen] = useState(false);
  // After useUrlSync's effect, so URL-applied font settings are measured.
  useEffect(fitDefaultCols, []);
  useEffect(() => {
    if (demoRequested || hasFrame()) return;
    demoRequested = true;
    void loadDemo();
  }, []);
  // A file dropped outside the workspace must not navigate the tab to it.
  useEffect(() => {
    const block = (e: DragEvent): void => e.preventDefault();
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  const adjust = (
    <Button size="md" onClick={() => setSheetOpen(true)} className="flex-1">
      <SlidersHorizontal size={20} aria-hidden="true" />
      {strings.controls.adjust}
    </Button>
  );

  return (
    <Dropzone
      onFile={(f) => void loadBlob(f, f.name)}
      className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 px-4 pb-32 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 lg:px-6 lg:pb-12"
    >
      <div className="flex min-w-0 flex-col gap-3">
        <SourcePanel />
        <OutputPane />
        <StatusLine />
        <ExportBar docked={!wide} dock={adjust} />
      </div>
      {wide ? (
        <div className="sticky top-[80px] max-h-[calc(100dvh-96px)] self-start overflow-y-auto overscroll-contain rounded-14 border border-line bg-surface">
          <Controls />
        </div>
      ) : (
        <Suspense fallback={null}>
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title={strings.controls.heading}>
            <Controls titled={false} />
          </Sheet>
        </Suspense>
      )}
    </Dropzone>
  );
}
