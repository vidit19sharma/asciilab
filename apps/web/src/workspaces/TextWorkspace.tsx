import { type JSX, useEffect } from "react";
import { DeferredAnimate } from "../animate/DeferredAnimate.tsx";
import { BannerControls } from "../components/BannerControls.tsx";
import { ExportBar } from "../components/ExportBar.tsx";
import { OutputPane } from "../components/OutputPane.tsx";
import { StatusLine } from "../components/StatusLine.tsx";
import { renderBanner } from "../lib/figlet.ts";
import { appStore, useAppStore } from "../state/store.ts";

export function TextWorkspace(): JSX.Element {
  const banner = useAppStore((s) => s.settings.banner);
  useEffect(() => {
    appStore.setState({ tab: "text" });
    return () => appStore.setState({ tab: "image" });
  }, []);
  // FIGlet is cheap enough to render synchronously on every edit.
  useEffect(() => {
    const t0 = performance.now();
    const bannerCells = renderBanner(banner);
    appStore.setState({ bannerCells, bannerMs: Math.round(performance.now() - t0) });
  }, [banner]);
  // No file loads here, but a dropped file must not navigate the tab away from the banner.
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
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 pb-16 md:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-3">
        <OutputPane variant="banner" />
        <StatusLine />
        <ExportBar />
      </div>
      <BannerControls />
      <DeferredAnimate />
    </div>
  );
}
