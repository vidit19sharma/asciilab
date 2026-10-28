import { type JSX, useEffect } from "react";
import { hasFrame, loadDemo } from "../app/controller.ts";
import { useRenderLoop } from "../app/useRenderLoop.ts";
import { Controls } from "../components/Controls/Controls.tsx";
import { ExportBar } from "../components/ExportBar.tsx";
import { OutputPane } from "../components/OutputPane.tsx";
import { SourcePanel } from "../components/SourcePanel.tsx";
import { StatusLine } from "../components/StatusLine.tsx";
import { useUrlSync } from "../state/urlState.ts";

/** The demo autoloads once per page load, so "Clear" sticks across tab switches. */
let demoRequested = false;

export function ImageWorkspace(): JSX.Element {
  useRenderLoop();
  useUrlSync();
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
