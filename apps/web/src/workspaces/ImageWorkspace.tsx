import { type JSX, useEffect } from "react";
import { hasFrame, loadDemo } from "../app/controller.ts";
import { useRenderLoop } from "../app/useRenderLoop.ts";
import { Controls } from "../components/Controls/Controls.tsx";
import { ExportBar } from "../components/ExportBar.tsx";
import { OutputPane } from "../components/OutputPane.tsx";
import { SourcePanel } from "../components/SourcePanel.tsx";
import { StatusLine } from "../components/StatusLine.tsx";
import { FONT_STACKS, fitColumns, getMeasureCtx, measureCell } from "../lib/measureFont.ts";
import { appStore } from "../state/store.ts";
import { useUrlSync } from "../state/urlState.ts";

/** The demo autoloads once per page load, so "Clear" sticks across tab switches. */
let demoRequested = false;
/** Default columns are fitted to the output pane once per page load, never again. */
let colsFitted = false;
/** `#output`'s p-6 on both sides, plus room for a classic (non-overlay) vertical scrollbar. */
const PANE_GUTTER_PX = 48 + 16;

/** Without a `c` URL param, make the default column count fit the pane at the current font. */
function fitDefaultCols(): void {
  if (colsFitted) return;
  colsFitted = true;
  const pane = document.getElementById("output")?.parentElement;
  if (pane == null || pane.clientWidth === 0) return; // no layout (jsdom)
  if (new URLSearchParams(window.location.search).has("c")) return;
  const { settings, setRuntime, setOptions } = appStore.getState();
  const ctx = getMeasureCtx();
  const px = settings.fontSize;
  // Every supported monospace face advances ~0.6em, so the fallback is the measured value too.
  const cellW = ctx === null ? px * 0.6 : measureCell(ctx, FONT_STACKS[settings.font], px).w;
  const cols = fitColumns(pane.clientWidth - PANE_GUTTER_PX, cellW);
  setRuntime({ defaultCols: cols });
  setOptions({ cols });
}

export function ImageWorkspace(): JSX.Element {
  useRenderLoop();
  useUrlSync();
  // After useUrlSync's effect, so URL-applied font settings are measured.
  useEffect(fitDefaultCols, []);
  useEffect(() => {
    if (demoRequested || hasFrame()) return;
    demoRequested = true;
    void loadDemo();
  }, []);
  // A file dropped outside the source panel must not navigate the tab to it.
  useEffect(() => {
    const block = (e: DragEvent): void => e.preventDefault();
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);
  return (
    <div className="max-w-screen-2xl mx-auto p-4 grid gap-4 grid-cols-1 min-[900px]:grid-cols-[280px_minmax(0,1fr)_320px]">
      <SourcePanel />
      <div className="flex flex-col gap-2 min-w-0">
        <OutputPane />
        <StatusLine />
        <ExportBar />
      </div>
      <Controls />
    </div>
  );
}
