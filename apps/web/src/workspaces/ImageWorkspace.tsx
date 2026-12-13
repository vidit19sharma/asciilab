import { SlidersHorizontal } from "@phosphor-icons/react";
import { type JSX, lazy, Suspense, useEffect, useState } from "react";
import { DeferredAnimate } from "../animate/DeferredAnimate.tsx";
import { hasFrame, loadBlob, loadDemo } from "../app/controller.ts";
import { useMediaQuery, WIDE_QUERY } from "../app/useMediaQuery.ts";
import { useRenderLoop } from "../app/useRenderLoop.ts";
import { Controls, ResetAllButton, useCalibration } from "../components/Controls/Controls.tsx";
import { Dropzone } from "../components/Dropzone.tsx";
import { ExportBar } from "../components/ExportBar.tsx";
import { OutputPane } from "../components/OutputPane.tsx";
import { SourcePanel } from "../components/SourcePanel.tsx";
import { StatusLine } from "../components/StatusLine.tsx";
import { Button } from "../components/ui/Button.tsx";
import { defaultCols, measureStage } from "../lib/fit.ts";
import { FONT_STACKS } from "../lib/measureFont.ts";
import { appStore } from "../state/store.ts";
import { useUrlSync } from "../state/urlState.ts";
import { strings } from "../strings.ts";

/** The demo autoloads once per page load, so "Clear" sticks across tab switches. */
let demoRequested = false;
/** Default columns are fitted to the output pane once per page load, never again. */
let colsFitted = false;
/** Phones only: vaul and the sheet load as their own chunk, off the desktop critical path. */
const Sheet = lazy(() => import("../components/ui/Sheet.tsx").then((m) => ({ default: m.Sheet })));

/** Without a `c` URL param, fit the default column count to the stage (`defaultCols`). */
function fitDefaultCols(): void {
  if (colsFitted) return;
  colsFitted = true;
  const out = document.getElementById("output");
  const pane = out?.parentElement;
  if (out == null || pane == null || pane.clientWidth === 0) return; // no layout (jsdom)
  if (new URLSearchParams(window.location.search).has("c")) return;
  const { settings, setRuntime, setOptions } = appStore.getState();
  const box = measureStage(pane, out, FONT_STACKS[settings.font]);
  const cols = defaultCols(box, settings.fontSize);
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

  const adjust = (
    <Button size="md" onClick={() => setSheetOpen(true)} className="flex-1 px-3!">
      <SlidersHorizontal size={20} aria-hidden="true" />
      {strings.controls.adjust}
    </Button>
  );

  return (
    <Dropzone
      onFile={(f) => void loadBlob(f, f.name)}
      className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 px-4 pb-32 md:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 lg:pb-12"
    >
      <div className="flex min-w-0 flex-col gap-3">
        <SourcePanel />
        <OutputPane />
        <StatusLine />
        <ExportBar docked={!wide} dock={adjust} />
      </div>
      {wide ? (
        // A row-tall column bounds the sticky inspector: it stops at the end of the workspace row
        // instead of riding over the Animated GIF section in the next one.
        <div className="min-w-0">
          <div className="sticky top-[80px] max-h-[calc(100dvh-96px)] overflow-y-auto overscroll-contain rounded-14 border border-line bg-surface">
            <Controls />
          </div>
        </div>
      ) : (
        <Suspense fallback={null}>
          <Sheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title={strings.controls.heading}
            actions={<ResetAllButton />}
          >
            <Controls titled={false} />
          </Sheet>
        </Suspense>
      )}
      <DeferredAnimate />
    </Dropzone>
  );
}
