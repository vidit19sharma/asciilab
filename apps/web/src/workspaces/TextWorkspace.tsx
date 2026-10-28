import { type JSX, useEffect } from "react";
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
  return (
    <div className="max-w-screen-2xl mx-auto p-4 grid gap-4 grid-cols-1 min-[900px]:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-2 min-w-0">
        <OutputPane />
        <StatusLine />
        <ExportBar />
      </div>
      <BannerControls />
    </div>
  );
}
