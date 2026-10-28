import { type JSX, useEffect } from "react";
import { computeCalibratedRamp } from "../../lib/calibrate.ts";
import { type DrawCtx, FONT_STACKS, getMeasureCtx } from "../../lib/measureFont.ts";
import { appStore, useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { Button } from "../ui/Button.tsx";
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

/**
 * The render inspector: common path first (mode, size, colour), finer tuning below.
 * `titled={false}` drops the visible heading when a surrounding sheet already shows it.
 */
export function Controls(props: { titled?: boolean }): JSX.Element {
  const resetAll = useAppStore((s) => s.resetAll);
  const titled = props.titled !== false;
  return (
    <aside aria-label={strings.controls.heading}>
      <div className="flex min-h-14 items-center justify-between gap-3 px-3">
        {titled && <h2 className="text-h3">{strings.controls.heading}</h2>}
        <Button variant="ghost" onClick={resetAll} className="ml-auto">
          {strings.controls.resetAll}
        </Button>
      </div>
      <ModeSection />
      <SizeSection />
      <ColorSection />
      <CharactersSection />
      <ToneSection />
      <DitherSection />
      <ModeSpecificSection />
    </aside>
  );
}
