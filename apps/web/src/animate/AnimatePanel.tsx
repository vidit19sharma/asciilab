import { type JSX, type ReactNode, useEffect, useRef } from "react";
import { type GifExport, GifStatus } from "../components/GifExport.tsx";
import { Button, labelClass } from "../components/ui/Button.tsx";
import { Segmented, type SegmentedOption } from "../components/ui/Segmented.tsx";
import { gifCopy } from "../export/gif/copy.ts";

export type Scale = "1" | "2";
const SCALES: readonly SegmentedOption<Scale>[] = [
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
];

export interface AnimatePanelProps {
  /** ≥ lg the 340 px panel; below, `display: contents` and Size joins the sticky action row. */
  readonly wide: boolean;
  readonly scale: Scale;
  onScale(next: Scale): void;
  readonly gif: GifExport;
  /** There is art and it fits a GIF. */
  readonly ready: boolean;
  /** Why Export is off for this art (too large), or null. */
  readonly note: string | null;
  onExport(): void;
  /** The animation chooser. */
  readonly children: ReactNode;
}

/**
 * Chooser + Size + the export slot (status left, one primary right, the export bar's order).
 * While busy the chooser and Size are inert and Cancel replaces Export in the same slot.
 */
export function AnimatePanel(props: AnimatePanelProps): JSX.Element {
  const busy = props.gif.state.kind === "busy";
  const exportRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wasBusy = useRef(false);
  // The slot's control swaps: focus follows it (Cancel on start, Export after).
  useEffect(() => {
    if (busy === wasBusy.current) return;
    wasBusy.current = busy;
    (busy ? cancelRef : exportRef).current?.focus({ preventScroll: true });
  }, [busy]);

  const size = (
    <Segmented
      hideLabel
      label={gifCopy.size}
      value={props.scale}
      options={SCALES}
      onChange={(v: Scale) => props.onScale(v)}
    />
  );
  const button = props.wide ? "sm" : "md";
  return (
    <div className="animate-panel">
      {props.wide && (
        <span aria-hidden="true" className={labelClass}>
          {gifCopy.animation}
        </span>
      )}
      <div inert={busy} className="flex min-w-0 flex-col gap-4">
        {props.children}
        {props.wide && (
          <div className="flex items-center justify-between gap-4">
            {/* The visible twin of the group's aria-label (`hideLabel`), kept out of the a11y tree. */}
            <span aria-hidden="true" className={labelClass}>
              {gifCopy.size}
            </span>
            <div className="w-36 shrink-0">{size}</div>
          </div>
        )}
        {props.note !== null && <p className="m-0 text-caption text-text-2">{props.note}</p>}
      </div>
      <div className={`animate-actions ${props.wide ? "" : "material-bar"}`}>
        <GifStatus state={props.gif.state} />
        <div className="flex flex-1 items-center gap-3 lg:flex-none">
          {!props.wide && (
            <div inert={busy} className="w-28 shrink-0">
              {size}
            </div>
          )}
          {busy ? (
            <Button
              ref={cancelRef}
              size={button}
              className="flex-1"
              onClick={() => props.gif.cancel()}
            >
              {gifCopy.cancel}
            </Button>
          ) : (
            <Button
              ref={exportRef}
              variant="primary"
              size={button}
              className="flex-1"
              disabled={!props.ready}
              onClick={props.onExport}
            >
              {gifCopy.export}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
