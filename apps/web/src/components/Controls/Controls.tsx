import { type JSX, useEffect } from "react";
import { computeCalibratedRamp } from "../../lib/calibrate.ts";
import { type DrawCtx, FONT_STACKS, getMeasureCtx } from "../../lib/measureFont.ts";
import type { InspectorMode } from "../../state/inspector.ts";
import { appStore, useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { Button } from "../ui/Button.tsx";
import { Segmented, type SegmentedOption } from "../ui/Segmented.tsx";
import {
  ColorSection,
  DitherSection,
  ModeSpecificSection,
  ToneSection,
} from "./RenderSections.tsx";
import { SimplePanel } from "./SimplePanel.tsx";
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

export function ResetAllButton(): JSX.Element {
  const resetAll = useAppStore((s) => s.resetAll);
  return (
    <Button variant="ghost" onClick={resetAll}>
      {strings.controls.resetAll}
    </Button>
  );
}

const VIEW_OPTIONS = [
  { value: "simple", label: strings.inspector.simple },
  { value: "pro", label: strings.inspector.pro },
] as const satisfies readonly SegmentedOption<InspectorMode>[];

/** Simple | Pro. Toggling persists the choice and never resets values (spec §6). */
function InspectorToggle(): JSX.Element {
  const inspector = useAppStore((s) => s.inspector);
  const setInspector = useAppStore((s) => s.setInspector);
  return (
    <Segmented
      label={strings.inspector.label}
      hideLabel
      value={inspector}
      options={VIEW_OPTIONS}
      onChange={setInspector}
    />
  );
}

/**
 * The render inspector: Simple (style, size, invert) or Pro (all seven sections).
 * `titled={false}` drops the title row; the sheet shows the title and Reset all, and the view
 * toggle becomes the first body row.
 */
export function Controls(props: { titled?: boolean }): JSX.Element {
  const titled = props.titled !== false;
  const simple = useAppStore((s) => s.inspector === "simple");
  return (
    <aside aria-label={strings.controls.heading}>
      {titled ? (
        <div className="flex min-h-14 items-center justify-between gap-2 px-3">
          <h2 className="text-h3">{strings.controls.heading}</h2>
          <div className="min-w-0 max-w-40 flex-1">
            <InspectorToggle />
          </div>
          <ResetAllButton />
        </div>
      ) : (
        <div className="px-3 pb-3">
          <InspectorToggle />
        </div>
      )}
      {simple ? (
        <SimplePanel />
      ) : (
        <>
          <ModeSection />
          <SizeSection />
          <ColorSection />
          <CharactersSection />
          <ToneSection />
          <DitherSection />
          <ModeSpecificSection />
        </>
      )}
    </aside>
  );
}
