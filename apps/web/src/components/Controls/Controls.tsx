import { type JSX, useEffect } from "react";
import { computeCalibratedRamp } from "../../lib/calibrate.ts";
import { type DrawCtx, FONT_STACKS, getMeasureCtx } from "../../lib/measureFont.ts";
import { appStore, useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { Button, labelClass } from "../ui/Button.tsx";
import {
  ColorSection,
  DitherSection,
  ModeSpecificSection,
  ToneSection,
} from "./RenderSections.tsx";
import { CharactersSection, ModeSection, SizeSection } from "./SourceSections.tsx";

/** Keep `calibratedRamp` in step with the ramp and preview font while calibration is on. */
export function useCalibration(getCtx: () => DrawCtx | null = getMeasureCtx): void {
  const calibrate = useAppStore((s) => s.settings.calibrate);
  const ramp = useAppStore((s) => s.settings.options.ramp);
  const font = useAppStore((s) => s.settings.font);
  useEffect(() => {
    const calibratedRamp = calibrate
      ? computeCalibratedRamp(ramp, FONT_STACKS[font], getCtx())
      : null;
    appStore.setState({ calibratedRamp });
  }, [calibrate, ramp, font, getCtx]);
}

export function Controls(): JSX.Element {
  useCalibration();
  const resetAll = useAppStore((s) => s.resetAll);
  return (
    <aside
      aria-label={strings.controls.heading}
      className="border border-line bg-surface self-start"
    >
      <div className="flex items-center justify-between px-3 py-2">
        <h2 className={`${labelClass} text-text`}>{strings.controls.heading}</h2>
        <Button onClick={resetAll}>{strings.controls.resetAll}</Button>
      </div>
      <ModeSection />
      <SizeSection />
      <CharactersSection />
      <ToneSection />
      <DitherSection />
      <ColorSection />
      <ModeSpecificSection />
    </aside>
  );
}
