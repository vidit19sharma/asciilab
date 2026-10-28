import { type JSX, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { BannerControls } from "../components/BannerControls.tsx";
import { ExportBar } from "../components/ExportBar.tsx";
import { OutputPane } from "../components/OutputPane.tsx";
import { StatusLine } from "../components/StatusLine.tsx";
import { renderBanner } from "../lib/figlet.ts";
import { appStore, useAppStore } from "../state/store.ts";

export function TextWorkspace(): JSX.Element {
  // The preview font size is stage-only; changing it must not re-run FIGlet.
  const banner = useAppStore(
    useShallow(
      ({
        settings: {
          banner: { fontSize: _, ...figlet },
        },
      }) => figlet,
    ),
  );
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
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 pb-16 md:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-3">
        <OutputPane variant="banner" />
        <StatusLine />
        <ExportBar />
      </div>
      <BannerControls />
    </div>
  );
}
