import { type JSX, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { BannerControls } from "../components/BannerControls.tsx";
import { ExportBar } from "../components/ExportBar.tsx";
import { OutputPane } from "../components/OutputPane.tsx";
import { StatusLine } from "../components/StatusLine.tsx";
import { renderBanner } from "../lib/figlet.ts";
import { FONT_STACKS, fitFontSize, getMeasureCtx, measureCell } from "../lib/measureFont.ts";
import { appStore, useAppStore } from "../state/store.ts";

/** The default banner size is fitted to the stage once per page load, never over a user's choice. */
let bannerFontFitted = false;

function padX(el: Element): number {
  const cs = getComputedStyle(el);
  return Number.parseFloat(cs.paddingLeft) + Number.parseFloat(cs.paddingRight);
}

/** Shrink the default preview size (never below 12 px) so the default banner fits narrow stages. */
function fitBannerFont(): void {
  if (bannerFontFitted) return;
  bannerFontFitted = true;
  const out = document.getElementById("output");
  const scroller = out?.parentElement;
  const { settings, bannerCells, setSettings } = appStore.getState();
  if (out == null || scroller == null || scroller.clientWidth === 0 || bannerCells === null) return;
  const { fontSize } = settings.banner;
  const ctx = getMeasureCtx();
  // Every supported monospace face advances ~0.6em, so the fallback is the measured value too.
  const ratio =
    ctx === null ? 0.6 : measureCell(ctx, FONT_STACKS[settings.font], fontSize).w / fontSize;
  const avail = scroller.clientWidth - padX(scroller) - padX(out);
  const size = fitFontSize(avail, bannerCells.cols * ratio, fontSize);
  if (size !== fontSize) setSettings({ banner: { ...settings.banner, fontSize: size } });
}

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
  // After the first banner render above, so the fit sees its column count.
  useEffect(fitBannerFont, []);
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
    </div>
  );
}
