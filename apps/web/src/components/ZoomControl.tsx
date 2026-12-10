import { Minus, Plus } from "@phosphor-icons/react";
import type { JSX } from "react";
import { zoomStep } from "../lib/fit.ts";
import type { Zoom } from "../state/zoom.ts";
import { strings } from "../strings.ts";
import { Button, IconButton } from "./ui/Button.tsx";

/** − / readout / + / Fit. The `zoom-*` ids are what the converter's +, - and 0 shortcuts click. */
export function ZoomControl(props: {
  pct: number;
  fitted: boolean;
  onZoom: (zoom: Zoom) => void;
}): JSX.Element {
  return (
    <fieldset aria-label={strings.zoom.group} className="flex items-center">
      <IconButton
        id="zoom-out"
        size="sm"
        label={strings.zoom.out}
        icon={<Minus size={16} weight="bold" aria-hidden="true" />}
        onClick={() => props.onZoom(zoomStep(props.pct, -1))}
        className="rounded-full"
      />
      <span className="w-11 text-center text-readout text-text">
        {strings.zoom.readout(props.pct)}
      </span>
      <IconButton
        id="zoom-in"
        size="sm"
        label={strings.zoom.in}
        icon={<Plus size={16} weight="bold" aria-hidden="true" />}
        onClick={() => props.onZoom(zoomStep(props.pct, 1))}
        className="rounded-full"
      />
      <Button
        id="zoom-fit"
        variant="ghost"
        aria-pressed={props.fitted}
        aria-label={strings.zoom.fitLabel}
        onClick={() => props.onZoom("fit")}
        className="rounded-full pointer-coarse:min-w-11 aria-pressed:bg-accent-soft aria-pressed:text-text"
      >
        {strings.zoom.fit}
      </Button>
    </fieldset>
  );
}
